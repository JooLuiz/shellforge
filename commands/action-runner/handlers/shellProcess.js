/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Runs a shell step's command with child_process.spawn and gives the same results as
 * child_process.exec did (same command line, UTF-8 decoding, maxBuffer per stream with the
 * output cut at the limit, timeout kill, error fields), plus optional per-line callbacks.
 * Not in this file: Building the command and options (shellInvocation.js), failure messages
 * (shellFailure.js) and splitting lines (shellLineSplitter.js).
 * Key dependencies: Node.js child_process.spawn.
 * See also: action-runner/tests/shellProcessParity.test.js (pins the exec behavior)
 */

const { spawn } = require("node:child_process");
const util = require("node:util");
const { createLineSplitter } = require("./shellLineSplitter");
const { MAX_BUFFER_ERROR_CODE } = require("./shellFailure");

const KILL_SIGNAL = "SIGTERM";

let spawnProcess = spawn;

/** Tests only: replace spawn with a function returning a ChildProcess-like object; null restores it. */
function setShellSpawnForTests(fakeSpawn) {
  spawnProcess = fakeSpawn ?? spawn;
}

function outOfRange(name, expected, value) {
  const error = new RangeError(
    `The value of "${name}" is out of range. It must be ${expected}. Received ${util.inspect(value)}`
  );
  error.code = "ERR_OUT_OF_RANGE";
  return error;
}

// Same checks, order and messages as exec, which threw before starting the process.
function validateLimits({ timeout, maxBuffer }) {
  if (timeout != null && !(Number.isInteger(timeout) && timeout >= 0)) {
    throw outOfRange("timeout", "an unsigned integer", timeout);
  }

  if (maxBuffer != null && !(typeof maxBuffer === "number" && maxBuffer >= 0)) {
    throw outOfRange("options.maxBuffer", "a positive number", maxBuffer);
  }
}

function toExitError(code, signal, killed) {
  let errorCode = code;
  if (typeof code === "number" && code < 0) {
    try {
      errorCode = util.getSystemErrorName(code);
    } catch {
      errorCode = code;
    }
  }

  // Unlike exec, the message never contains the command line (it may hold secrets).
  return Object.assign(new Error("Command failed"), { code: errorCode, killed, signal });
}

// Printing a live line runs inside stream events: an error there must not escape and end the
// runner, so it is dropped (the output is still collected and stored).
function guardLineCallback(onLine) {
  return (line) => {
    try {
      onLine(line);
    } catch {
      // A failed live print must not break the step.
    }
  };
}

function createCollector(streamName, maxBuffer, onLine, onOverflow) {
  const chunks = [];
  let splitter = typeof onLine === "function" ? createLineSplitter(guardLineCallback(onLine)) : null;
  let byteLength = 0;
  let overflowed = false;

  // Splitting also runs inside stream events: on an error, live printing stops for this
  // stream, while collecting (and the stored result) goes on.
  const feedSplitter = (feed) => {
    if (!splitter) {
      return;
    }
    try {
      feed(splitter);
    } catch {
      splitter = null;
    }
  };

  const keep = (text) => {
    chunks.push(text);
    feedSplitter((lineSplitter) => lineSplitter.push(text));
  };

  return {
    add(chunk) {
      // Output still buffered after the cut is dropped (the streams are being destroyed).
      if (overflowed) {
        return;
      }

      if (maxBuffer === Infinity) {
        keep(chunk);
        return;
      }

      const chunkLength = Buffer.byteLength(chunk, "utf8");
      byteLength += chunkLength;

      if (byteLength > maxBuffer) {
        // Like exec: cut the chunk with a string slice at the remaining length.
        overflowed = true;
        keep(chunk.slice(0, maxBuffer - (byteLength - chunkLength)));
        const error = new RangeError(`${streamName} maxBuffer length exceeded`);
        error.code = MAX_BUFFER_ERROR_CODE;
        onOverflow(error);
        return;
      }

      keep(chunk);
    },
    flush() {
      feedSplitter((lineSplitter) => lineSplitter.flush());
    },
    hasLineHandler() {
      return typeof onLine === "function";
    },
    unprintedText() {
      return splitter ? splitter.pending() : "";
    },
    text() {
      return chunks.join("");
    },
  };
}

// Only with line callbacks (liveOutput), and only when there is text, so exec-style results
// keep their exact shape.
function collectUnprinted(stdout, stderr) {
  if (!stdout.hasLineHandler() && !stderr.hasLineHandler()) {
    return null;
  }
  const unprinted = { stdout: stdout.unprintedText(), stderr: stderr.unprintedText() };
  return unprinted.stdout || unprinted.stderr ? unprinted : null;
}

/**
 * Runs `command` with exec-style options ({ cwd, env, shell, timeout, maxBuffer, windowsHide }).
 * With `options.args` (an array) `command` is the program, spawned directly without a shell, so
 * each argument is one argv element; exactly one of `shell` / `args` is set. Resolves to { stdout, stderr, exitCode: 0 }; rejects with { error, stdout, stderr, elapsedMs,
 * invalidInput?, unprinted? }. `onStdoutLine` / `onStderrLine` (optional) get each line while it
 * runs; `unprinted` ({ stdout, stderr }) holds the unfinished lines they didn't get when it was stopped.
 */
function runShellProcess(command, options, { onStdoutLine, onStderrLine } = {}) {
  const startedAt = Date.now();
  const { timeout = 0, maxBuffer, shell, args, ...otherOptions } = options;
  const isDirectSpawn = Array.isArray(args);
  // Like exec: a shell that isn't a string (false, a number, unset) means the system shell.
  const spawnOptions = isDirectSpawn
    ? { ...otherOptions, shell: false }
    : { ...otherOptions, shell: typeof shell === "string" ? shell : true };

  return new Promise((resolve, reject) => {
    let child;
    try {
      validateLimits({ timeout, maxBuffer });
      child = isDirectSpawn
        ? spawnProcess(command, args, spawnOptions)
        : spawnProcess(command, spawnOptions);
    } catch (error) {
      // Bad limits, an empty env name (EINVAL) or a NUL byte fail before the process starts.
      reject({ error, stdout: "", stderr: "", elapsedMs: Date.now() - startedAt, invalidInput: true });
      return;
    }

    let failure = null;
    let killed = false;
    let finished = false;
    let timer = null;

    const destroyStreams = () => {
      child.stdout?.destroy();
      child.stderr?.destroy();
    };

    const finish = (code, signal) => {
      if (finished) {
        return;
      }
      finished = true;
      clearTimeout(timer);
      // A stopped process may have been cut mid-write (e.g. halfway through a secret, which
      // then can't be masked), so its unfinished last line isn't printed live; it is still
      // stored, and handed back as `unprinted` so the handler can show it with --verbose.
      const isStopped = killed || signal != null;
      if (!isStopped) {
        stdout.flush();
        stderr.flush();
      }

      const result = { stdout: stdout.text(), stderr: stderr.text() };
      if (!failure && code === 0 && signal == null) {
        resolve({ ...result, exitCode: 0 });
        return;
      }

      const error = failure ?? toExitError(code, signal ?? null, child.killed || killed);
      const unprinted = isStopped ? collectUnprinted(stdout, stderr) : null;
      reject({ error, ...result, elapsedMs: Date.now() - startedAt, ...(unprinted ? { unprinted } : {}) });
    };

    const kill = () => {
      destroyStreams();
      killed = true;
      try {
        child.kill(KILL_SIGNAL);
      } catch (error) {
        // Keep an earlier cause (e.g. the maxBuffer overflow that started this kill).
        failure ??= error;
        finish();
      }
    };

    const onOverflow = (error) => {
      failure ??= error;
      kill();
    };

    const effectiveMaxBuffer = maxBuffer ?? Infinity;
    const stdout = createCollector("stdout", effectiveMaxBuffer, onStdoutLine, onOverflow);
    const stderr = createCollector("stderr", effectiveMaxBuffer, onStderrLine, onOverflow);

    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk) => stdout.add(chunk));
    child.stderr?.on("data", (chunk) => stderr.add(chunk));

    child.on("error", (error) => {
      failure ??= error;
      destroyStreams();
      finish();
    });
    child.on("close", finish);

    if (timeout > 0) {
      timer = setTimeout(kill, timeout);
    }
  });
}

module.exports = {
  runShellProcess,
  setShellSpawnForTests,
};

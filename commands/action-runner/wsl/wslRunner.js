/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as
 * published by the Free Software Foundation, either version 3 of the
 * License, or (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU Affero General Public License for more details.
 */

"use strict";

/**
 * Role: Runs a POSIX sh script inside WSL: `wsl.exe [-d distro] --cd / -e sh -c 'eval "$SFW_SCRIPT"'`.
 * The script and every value travel as environment variables listed in WSLENV, never on the
 * command line, so paths need no quoting. stdin is free for data (a Buffer, text or a stream).
 * Not in this file: The scripts (wslPathOps.js, wslListPaths.js, wslCopyPath.js, wslFileOps.js)
 * and turning a result into an error (wslErrors.js).
 * Key dependencies: Node.js child_process and stream modules, shellEnv (WSLENV merge).
 * See also: action-runner/handlers/shellEnv.js
 */

const { spawn } = require("node:child_process");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const { findEnvKey, mergeWslEnv } = require("../handlers/shellEnv");

const SCRIPT_ENV_NAME = "SFW_SCRIPT";
const BOOTSTRAP_COMMAND = `eval "$${SCRIPT_ENV_NAME}"`;

/** wsl.exe arguments; the script itself comes from the environment. */
function buildWslArgs(distro) {
  return [...(distro ? ["-d", distro] : []), "--cd", "/", "-e", "sh", "-c", BOOTSTRAP_COMMAND];
}

/** Process environment: the current one plus the values, forwarded to WSL through WSLENV. */
function buildWslEnv(values, baseEnv = process.env) {
  const env = { ...baseEnv };
  const names = Object.keys(values);

  names.forEach((name) => {
    env[name] = values[name];
  });

  const wslEnvKey = findEnvKey(env, "WSLENV", true);
  env[wslEnvKey] = mergeWslEnv(env[wslEnvKey], names);
  // wsl.exe's own messages come out as UTF-8 instead of UTF-16.
  env[findEnvKey(env, "WSL_UTF8", true)] = "1";
  return env;
}

function defaultLauncher({ distro, env }) {
  return spawn("wsl.exe", buildWslArgs(distro), { env, windowsHide: true, stdio: "pipe" });
}

let launcher = defaultLauncher;

/**
 * Tests only: replace how the process starts. `launch({ distro, env, script })` must return a
 * ChildProcess-like object. Pass null to restore wsl.exe.
 */
function setWslLauncherForTests(launch) {
  launcher = launch ?? defaultLauncher;
}

/** Sends `input` to stdin. A stream error is reported; a script that stops reading early is not. */
async function writeInput(child, input) {
  child.stdin.on("error", () => {});

  if (input instanceof Readable) {
    await pipeline(input, child.stdin);
    return;
  }

  child.stdin.end(input ?? undefined);
}

/**
 * Once the process is gone: stops an input stream it didn't read to the end and waits until the
 * stream has closed, so e.g. a file it reads from is released before the caller deletes it.
 */
async function releaseInput(input, inputDone) {
  if (input instanceof Readable && !input.closed) {
    const closed = new Promise((resolve) => input.once("close", resolve));
    input.destroy();
    await closed;
  }
  await inputDone;
}

function startTimer(timeoutMs, onTimeout) {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
    return null;
  }
  return setTimeout(onTimeout, timeoutMs);
}

/**
 * Runs `script` (which reads its values from `env`, e.g. "$SFW_PATH") in `distro` (null = default).
 * `timeoutMs` (optional) stops wsl.exe after that long; killing wsl.exe ends the script inside WSL.
 * Resolves to { stdout: Buffer, stderr: string, exitCode, spawnError, inputError, timedOut,
 * timeoutMs } once the process is gone and its input released; never rejects.
 */
function runWslScript({ script, env = {}, distro = null, input, timeoutMs }) {
  const values = { ...env, [SCRIPT_ENV_NAME]: script };

  return new Promise((resolve) => {
    const stdoutChunks = [];
    const stderrChunks = [];
    let settled = false;
    let processGone = false;
    let inputError = null;
    let timedOut = false;
    let timer = null;
    let inputDone = Promise.resolve();

    const finish = (result) => {
      if (settled) {
        return;
      }
      settled = true;
      processGone = true;
      clearTimeout(timer);
      releaseInput(input, inputDone).then(() =>
        resolve({
          stdout: Buffer.concat(stdoutChunks),
          stderr: Buffer.concat(stderrChunks).toString("utf8"),
          inputError,
          timedOut,
          timeoutMs: timedOut ? timeoutMs : null,
          ...result,
        })
      );
    };

    let child;
    try {
      child = launcher({ distro, env: buildWslEnv(values), script });
    } catch (error) {
      finish({ exitCode: null, spawnError: error });
      return;
    }

    child.stdout.on("data", (chunk) => stdoutChunks.push(chunk));
    child.stderr.on("data", (chunk) => stderrChunks.push(chunk));
    child.on("error", (error) => finish({ exitCode: null, spawnError: error }));
    child.on("close", (code) => finish({ exitCode: code, spawnError: null }));

    timer = startTimer(timeoutMs, () => {
      timedOut = true;
      child.kill();
    });

    inputDone = writeInput(child, input).catch((error) => {
      // After the process is gone its exit code is the result; a cut-off input is expected then.
      if (!processGone) {
        inputError = error;
        child.kill();
      }
    });
  });
}

module.exports = {
  runWslScript,
  buildWslArgs,
  buildWslEnv,
  setWslLauncherForTests,
  BOOTSTRAP_COMMAND,
  SCRIPT_ENV_NAME,
};

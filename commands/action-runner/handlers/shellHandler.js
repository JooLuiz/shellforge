/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Executes shell commands from action steps and exposes output to context; with
 *   liveOutput, prints each output line while the command runs.
 * Not in this file: Running the process (shellProcess.js), env building (shellEnv.js)
 *   and failure messages (shellFailure.js).
 * Key dependencies: shellProcess.runShellProcess and runtime context storage.
 * See also: action-runner/runSteps.js, README.md
 */

const { registerSecret, registerSecretValue } = require("../secretRegistry");
const { parseOutput } = require("../parseOutput");
const { runShellProcess } = require("./shellProcess");
const { hasStepEnv, buildProcessEnv } = require("./shellEnv");
const {
  DEFAULT_MAX_BUFFER,
  NOT_FOUND_ERROR_CODE,
  buildFailureMessage,
  buildFailureReason,
  isMissingWorkingDirectory,
  resolveExitCode,
} = require("./shellFailure");
const { markNotRetryable } = require("../stepRetry");

function resolveCommand(step) {
  if (typeof step.command === "string" && step.command.length > 0) {
    return step.command;
  }

  if (Array.isArray(step.commands) && step.commands.length > 0) {
    return step.commands.join("; ");
  }

  throw new Error('[Action Runner] shell step requires "command" or "commands"');
}

function executeCommand(command, options, lineHandlers) {
  return runShellProcess(command, options, lineHandlers);
}

// With secret: true, stdout becomes a secret only once the command ends, so it is never streamed.
function isLiveOutput(step) {
  return step.liveOutput === true && step.secret !== true;
}

// Live lines always print (not only with --verbose) through the action logger, which masks secrets.
function buildLineHandlers(resources, logInfo) {
  const printLine = (streamName) => (line) => {
    const text = `shell ${streamName}: ${line}`;

    if (typeof resources?.logMessage === "function") {
      resources.logMessage("info", resources.actionName, text);
      return;
    }

    logInfo(text);
  };

  return { onStdoutLine: printLine("stdout"), onStderrLine: printLine("stderr") };
}

// Bad input and a missing shell program can't be fixed by retrying.
// A missing cwd can (a network drive may come back), so it stays retryable.
function isNotRetryable(executionError, step) {
  if (executionError.invalidInput === true) {
    return true;
  }

  return (
    executionError.error?.code === NOT_FOUND_ERROR_CODE &&
    !isMissingWorkingDirectory(executionError.error, step)
  );
}

function buildExecOptions(step, resolvedCommand) {
  const shellExecutable = step.shell ?? "powershell.exe";
  const shellArgs = step.shellArgs ?? [];
  const baseOptions = {
    cwd: step.cwd,
    timeout: step.timeout ?? 0,
    maxBuffer: step.maxBuffer ?? DEFAULT_MAX_BUFFER,
    windowsHide: true,
  };

  const processEnv = buildProcessEnv(step);
  if (processEnv) {
    baseOptions.env = processEnv;
  }

  if (shellArgs.length === 0) {
    return {
      command: resolvedCommand,
      options: { ...baseOptions, shell: shellExecutable },
    };
  }

  const encodedCommand = Buffer.from(resolvedCommand, "utf16le").toString("base64");
  const fullInvocation = [shellExecutable, ...shellArgs, "-EncodedCommand", encodedCommand].join(" ");

  return {
    command: fullInvocation,
    options: { ...baseOptions, shell: true },
  };
}

function registerSecretOutput(step, stdout) {
  if (step.secret !== true || typeof stdout !== "string") {
    return;
  }

  registerSecret(stdout);
  registerSecret(stdout.trim());
}

function logOutput(logInfo, stdout, stderr) {
  const trimmedStdout = stdout?.trim();
  const trimmedStderr = stderr?.trim();

  if (trimmedStdout) {
    logInfo(`stdout:\n${trimmedStdout}`);
  }

  if (trimmedStderr) {
    logInfo(`stderr:\n${trimmedStderr}`);
  }
}

// A stopped command's unfinished last line isn't printed live (it may end halfway through a
// secret). Like the output block without liveOutput, it is shown only with --verbose (logInfo).
function logUnprintedLines(logInfo, unprinted) {
  for (const streamName of ["stdout", "stderr"]) {
    const text = unprinted?.[streamName];
    if (text) {
      logInfo(`shell ${streamName} (unfinished line, not printed live): ${text}`);
    }
  }
}

function hasStoreAs(step) {
  return typeof step.storeAs === "string" && step.storeAs.length > 0;
}

function hasOutputFormat(step) {
  return typeof step.outputFormat === "string" && step.outputFormat.length > 0;
}

// Adds `parsed` only when outputFormat is set, so the default shape stays { stdout, stderr, exitCode }.
// lenient: on the ignoreExitCode path a parse error is logged and `parsed` is left out.
function buildStoredResult(step, result, logInfo, { lenient }) {
  if (!hasOutputFormat(step)) {
    return result;
  }

  try {
    const parsed = parseOutput(result.stdout ?? "", step.outputFormat, "shell");

    if (step.secret === true) {
      registerSecretValue(parsed);
    }

    return { ...result, parsed };
  } catch (parseError) {
    if (!lenient) {
      throw parseError;
    }

    logInfo(`warning: ${parseError.message}; "parsed" was not stored`);
    return result;
  }
}

// A failure with no exit code (bad input, spawn error, timeout, signal) is stored as exitCode 1;
// log why so it isn't silent. buildFailureReason masks secrets; stderr is already printed (by
// logOutput, or line by line with liveOutput), so only the reason is shown. A plain exit code needs no line.
function logIgnoredFailureReason(logInfo, executionError, step) {
  if (typeof executionError.error?.code !== "number") {
    logInfo(`Ignoring shell failure: ${buildFailureReason(executionError, step)}`);
  }
}

async function handleShell(resources, step, logInfo, runtimeContext) {
  const resolvedCommand = resolveCommand(step);
  const { command: finalCommand, options: execOptions } = buildExecOptions(step, resolvedCommand);

  // Log only the readable command (masked by the logger); never log finalCommand / -EncodedCommand.
  logInfo(`Running shell command: ${resolvedCommand}`);

  if (hasStepEnv(step)) {
    logInfo(`with env: ${Object.keys(step.env).join(", ")}`);
  }

  const liveOutput = isLiveOutput(step);
  const lineHandlers = liveOutput ? buildLineHandlers(resources, logInfo) : undefined;
  let shellResult;

  try {
    shellResult = await executeCommand(finalCommand, execOptions, lineHandlers);
  } catch (executionError) {
    if (liveOutput) {
      logUnprintedLines(logInfo, executionError.unprinted);
    }

    if (step.ignoreExitCode === true) {
      registerSecretOutput(step, executionError.stdout);
      if (!liveOutput) {
        logOutput(logInfo, executionError.stdout, executionError.stderr);
      }
      logIgnoredFailureReason(logInfo, executionError, step);

      if (hasStoreAs(step)) {
        const failureResult = {
          stdout: executionError.stdout,
          stderr: executionError.stderr,
          exitCode: resolveExitCode(executionError.error),
        };
        runtimeContext[step.storeAs] = buildStoredResult(step, failureResult, logInfo, { lenient: true });
        logInfo(`Stored shell failure output in context.${step.storeAs}`);
      }

      return null;
    }

    const failure = new Error(buildFailureMessage(executionError, step), {
      cause: executionError,
    });
    throw isNotRetryable(executionError, step) ? markNotRetryable(failure) : failure;
  }

  // Outside the try: a parse error must fail the step as itself, not as a shell failure.
  registerSecretOutput(step, shellResult.stdout);
  if (!liveOutput) {
    logOutput(logInfo, shellResult.stdout, shellResult.stderr);
  }

  if (hasStoreAs(step)) {
    runtimeContext[step.storeAs] = buildStoredResult(step, shellResult, logInfo, { lenient: false });
    logInfo(`Stored shell output in context.${step.storeAs}`);
  }

  return null;
}

module.exports = {
  handleShell,
  buildProcessEnv,
};

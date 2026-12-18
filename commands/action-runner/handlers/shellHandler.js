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
 * Role: Executes shell commands from action steps and exposes output to context.
 * Not in this file: Interactive terminal orchestration for long-running sessions,
 *   env building (shellEnv.js) and failure messages (shellFailure.js).
 * Key dependencies: Node.js child_process.exec and runtime context storage.
 * See also: action-runner/runSteps.js, README.md
 */

const { exec } = require("node:child_process");
const { registerSecret, registerSecretValue } = require("../secretRegistry");
const { parseOutput } = require("../parseOutput");
const { hasStepEnv, buildProcessEnv } = require("./shellEnv");
const { DEFAULT_MAX_BUFFER, buildFailureMessage, resolveExitCode } = require("./shellFailure");
const { markNotRetryable } = require("../stepRetry");

const SHELL_NOT_FOUND_CODE = "ENOENT";

function resolveCommand(step) {
  if (typeof step.command === "string" && step.command.length > 0) {
    return step.command;
  }

  if (Array.isArray(step.commands) && step.commands.length > 0) {
    return step.commands.join("; ");
  }

  throw new Error('[Action Runner] shell step requires "command" or "commands"');
}

function executeCommand(command, options) {
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    exec(command, options, (error, stdout, stderr) => {
      if (error) {
        reject({ error, stdout, stderr, elapsedMs: Date.now() - startedAt });
        return;
      }

      resolve({ stdout, stderr, exitCode: 0 });
    });
  });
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

async function handleShell(_resources, step, logInfo, runtimeContext) {
  const resolvedCommand = resolveCommand(step);
  const { command: finalCommand, options: execOptions } = buildExecOptions(step, resolvedCommand);

  // Log only the readable command (masked by the logger); never log finalCommand / -EncodedCommand.
  logInfo(`Running shell command: ${resolvedCommand}`);

  if (hasStepEnv(step)) {
    logInfo(`with env: ${Object.keys(step.env).join(", ")}`);
  }

  let shellResult;

  try {
    shellResult = await executeCommand(finalCommand, execOptions);
  } catch (executionError) {
    if (step.ignoreExitCode === true) {
      registerSecretOutput(step, executionError.stdout);
      logOutput(logInfo, executionError.stdout, executionError.stderr);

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
    // The shell program doesn't exist: retrying can't fix that.
    throw executionError.error?.code === SHELL_NOT_FOUND_CODE ? markNotRetryable(failure) : failure;
  }

  // Outside the try: a parse error must fail the step as itself, not as a shell failure.
  registerSecretOutput(step, shellResult.stdout);
  logOutput(logInfo, shellResult.stdout, shellResult.stderr);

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

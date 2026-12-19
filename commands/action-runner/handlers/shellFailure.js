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
 * Role: Turns a failed shell execution into a safe error message and a numeric exit code.
 * Not in this file: Command execution (shellHandler.js).
 * Key dependencies: secretRegistry redaction. Messages never include the command line.
 * See also: action-runner/handlers/shellHandler.js
 */

const { redactSecrets } = require("../secretRegistry");

const DEFAULT_MAX_BUFFER = 10 * 1024 * 1024;
const MAX_BUFFER_ERROR_CODE = "ERR_CHILD_PROCESS_STDIO_MAXBUFFER";

function isTimeoutKill(step, elapsedMs) {
  return (
    typeof step.timeout === "number" &&
    step.timeout > 0 &&
    typeof elapsedMs === "number" &&
    elapsedMs >= step.timeout
  );
}

function describeFailure(error, step, elapsedMs) {
  if (error?.killed && error.signal) {
    return isTimeoutKill(step, elapsedMs)
      ? `timed out after ${step.timeout}ms (signal ${error.signal})`
      : `killed by signal ${error.signal}`;
  }

  if (error?.code === MAX_BUFFER_ERROR_CODE) {
    return `output exceeded maxBuffer (${step.maxBuffer ?? DEFAULT_MAX_BUFFER} bytes)`;
  }

  if (typeof error?.code === "string") {
    return `failed to start shell: ${error.code}`;
  }

  return `exit code ${error?.code ?? "unknown"}`;
}

function buildFailureMessage(executionError, step = {}) {
  const trimmedStderr = executionError.stderr?.trim();
  const stderrSuffix = trimmedStderr ? `. stderr: ${trimmedStderr}` : "";
  const reason = describeFailure(executionError.error, step, executionError.elapsedMs);

  return redactSecrets(`[Action Runner] Shell command failed: ${reason}${stderrSuffix}`);
}

function resolveExitCode(error) {
  return typeof error?.code === "number" ? error.code : 1;
}

module.exports = {
  DEFAULT_MAX_BUFFER,
  buildFailureMessage,
  resolveExitCode,
};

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
 * Role: Shared error helpers for the path steps (listPaths, copyPath, deletePath, createDir).
 * Not in this file: Which codes are permanent (fileErrorCodes.js) and running retries (stepRetry.js).
 * Key dependencies: stepRetry.markNotRetryable, fileErrorCodes.isPermanentFileError.
 * See also: action-runner/handlers/apiSaveTo.js (same pattern for downloads)
 */

const path = require("node:path");
const { markNotRetryable } = require("../stepRetry");
const { isPermanentFileError } = require("../fileErrorCodes");
const { resolveFileTarget } = require("../wsl/wslPaths");

function notRetryablePathError(action, message) {
  return markNotRetryable(new Error(`[Action Runner] ${action}: ${message}`));
}

/**
 * Adds the step context to a file system error, keeping its `code`, and marks permanent ones
 * (wrong path shape) not retryable. Errors without a code, or already marked, are returned as they are.
 */
function toPathStepError(action, verb, targetPath, error) {
  if (!error || typeof error !== "object" || typeof error.code !== "string" || error.retryable === false) {
    return error;
  }

  const stepError = new Error(`[Action Runner] ${action}: can't ${verb} "${targetPath}": ${error.message}`, {
    cause: error,
  });
  stepError.code = error.code;
  return isPermanentFileError(error) ? markNotRetryable(stepError) : stepError;
}

/**
 * Returns `value` resolved to an absolute path. A value that isn't a non-empty string after
 * interpolation (e.g. a whole listPaths entry instead of its `.path`) is a config error, not retried.
 */
function resolveStepPath(value, action, fieldName) {
  if (typeof value === "string" && value.trim().length > 0) {
    return path.resolve(value);
  }

  const isEntryObject = value !== null && typeof value === "object" && typeof value.path === "string";
  const hint = isEntryObject ? ' (got an object: use its ".path", e.g. {{context.entry.path}})' : "";
  throw notRetryablePathError(action, `"${fieldName}" must be a non-empty path${hint}`);
}

/**
 * Like resolveStepPath, but on Windows a WSL path ("/home/x", "\\wsl.localhost\Ubuntu\x") becomes a
 * WSL target and "/mnt/c/x" becomes "C:\x" (wslPaths.js). Returns { kind: "native", path } or
 * { kind: "wsl", path, distro, ... }. A bad "wslDistro" is a config error, not retried.
 */
function resolveStepTarget(step, fieldName, action) {
  resolveStepPath(step[fieldName], action, fieldName);
  const { target, issue } = resolveFileTarget(step[fieldName], { wsl: step.wsl, wslDistro: step.wslDistro });

  if (issue) {
    throw notRetryablePathError(action, issue);
  }
  return target;
}

module.exports = {
  notRetryablePathError,
  toPathStepError,
  resolveStepPath,
  resolveStepTarget,
};

/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Turns a failed WSL script result (wslRunner.runWslScript) into an Error.
 * - wsl.exe missing or the distro unknown: final, not retried.
 * - A script exit code from wslExitCodes.js: an error with a Node.js `code` (ENOENT, EEXIST,
 *   ERR_FS_CP_*, ...), so the callers' usual wrapping and retry rules apply unchanged.
 * - Anything else (the WSL VM still starting, a tool error): a plain, retryable error.
 * Not in this file: Running scripts (wslRunner.js).
 * Key dependencies: stepRetry.markNotRetryable, wslExitCodes.
 * See also: action-runner/handlers/pathStepErrors.js (toPathStepError)
 */

const { markNotRetryable } = require("../stepRetry");
const { WSL_EXIT_CODES, ERROR_CODE_BY_EXIT_CODE } = require("./wslExitCodes");

// The text is translated (e.g. Portuguese), but the code is stable.
const DISTRO_NOT_FOUND_CODE = /DISTRO_NOT_FOUND/;
const COPY_SHAPE_CODE = /^(ERR_FS_CP_[A-Z_]+):\s*/;
// wsl.exe's own failures (e.g. an unknown distro) end with 0xFFFFFFFF and are printed on stdout;
// the scripts use small exit codes, so their stdout (file content, listings) is never read here.
const WSL_EXE_FAILURE_EXIT_CODES = new Set([4294967295, -1]);
const MAX_WSL_EXE_MESSAGE_LENGTH = 300;

/** wsl.exe's own message (UTF-8, since WSL_UTF8=1 is set), or "" when the script itself ran. */
function readWslExeOutput(result) {
  if (!WSL_EXE_FAILURE_EXIT_CODES.has(result.exitCode) || result.stdout == null) {
    return "";
  }
  return (Buffer.isBuffer(result.stdout) ? result.stdout.toString("utf8") : String(result.stdout)).trim();
}

function readMessage(result) {
  const text = result.stderr.trim();
  if (text.length > 0) {
    return text;
  }
  const wslExeText = readWslExeOutput(result).replace(/\s*\r?\n\s*/g, " ");
  return wslExeText.length > 0 ? wslExeText.slice(0, MAX_WSL_EXE_MESSAGE_LENGTH) : `exit code ${result.exitCode}`;
}

/**
 * The script's own message: the last non-empty stderr line. The scripts write one line before
 * they exit, and wsl.exe may print its own warnings (e.g. "wsl: ... localhost ...") before it.
 */
function readScriptMessage(result) {
  const lines = result.stderr.split(/\r?\n/).filter((line) => line.trim().length > 0);
  return lines.length > 0 ? lines[lines.length - 1].trim() : `exit code ${result.exitCode}`;
}

function describeDistro(distro) {
  return distro ? `WSL distro "${distro}"` : "default WSL distro";
}

/** A not-retryable error for problems retrying can't fix, or null. */
function findInfrastructureError(result, prefix, distro) {
  if (result.timedOut) {
    // Retryable: wsl.exe may have been stuck starting the VM.
    return new Error(`${prefix} WSL command timed out after ${result.timeoutMs}ms (${describeDistro(distro)})`);
  }

  if (result.spawnError) {
    const isMissing = result.spawnError.code === "ENOENT";
    const message = isMissing
      ? `${prefix} wsl.exe was not found (is WSL installed?)`
      : `${prefix} can't start wsl.exe: ${result.spawnError.message}`;
    const error = new Error(message, { cause: result.spawnError });
    return isMissing ? markNotRetryable(error) : error;
  }

  if (DISTRO_NOT_FOUND_CODE.test(result.stderr) || DISTRO_NOT_FOUND_CODE.test(readWslExeOutput(result))) {
    return markNotRetryable(new Error(`${prefix} ${describeDistro(distro)} was not found (see "wsl -l")`));
  }

  return null;
}

/** An error carrying a file system `code`, like the ones Node's fs functions throw. */
function codedError(code, message) {
  const error = new Error(`${code}: ${message}`);
  error.code = code;
  return error;
}

/**
 * Returns the Error for a failed `result`. `prefix` is e.g. "[Action Runner] copyPath:".
 * Errors with a `code` are meant to be wrapped by the caller (toPathStepError and friends).
 */
function toWslFailure(result, { prefix, distro = null }) {
  const infrastructureError = findInfrastructureError(result, prefix, distro);
  if (infrastructureError) {
    return infrastructureError;
  }

  const message = readScriptMessage(result);
  const fileErrorCode = ERROR_CODE_BY_EXIT_CODE.get(result.exitCode);
  if (fileErrorCode) {
    return codedError(fileErrorCode, message);
  }

  if (result.exitCode === WSL_EXIT_CODES.REFUSED || result.exitCode === WSL_EXIT_CODES.MISSING_TOOL) {
    return markNotRetryable(new Error(`${prefix} ${message}`));
  }

  if (result.exitCode === WSL_EXIT_CODES.COPY_SHAPE) {
    const match = COPY_SHAPE_CODE.exec(message);
    return codedError(match ? match[1] : "ERR_FS_CP_EINVAL", match ? message.slice(match[0].length) : message);
  }

  if (result.inputError) {
    return result.inputError;
  }

  return new Error(`${prefix} WSL command failed (${describeDistro(distro)}): ${readMessage(result)}`);
}

/** True when the script finished with exit code 0 in time and its input was fully sent. */
function isWslSuccess(result) {
  return !result.spawnError && !result.inputError && !result.timedOut && result.exitCode === 0;
}

module.exports = {
  toWslFailure,
  isWslSuccess,
  readScriptMessage,
};

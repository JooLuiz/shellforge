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
 * Role: Saves an apiRequest response body to a file ("saveTo", or "saveToDir" + "fileName").
 * The body is streamed to a ".part" file in the target's folder and renamed into place, so a failed
 * or timed-out download never leaves a half-written target behind. On Windows a WSL path
 * (wsl/wslPaths.js) is downloaded locally first and then moved into WSL (wsl/wslFileOps.js).
 * Not in this file: Sending the request (apiRequestHandler.js) and config validation (apiRequestValidator.js).
 * Key dependencies: Node.js crypto, fs, path and stream modules, stepRetry.markNotRetryable.
 * See also: action-runner/handlers/apiRequestHandler.js, action-runner/handlers/writeFileHandler.js
 */

const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { displayPath } = require("../wsl/wslPaths");
const { saveLocalFileInWsl } = require("../wsl/wslFileOps");
const { resolveFileStepTarget } = require("../wsl/wslStepTarget");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const { markNotRetryable } = require("../stepRetry");
// Wrong path shape: retrying can't fix it. Lock/permission errors stay retryable (often temporary on Windows).
const { PERMANENT_FILE_ERROR_CODES } = require("../fileErrorCodes");

const ERROR_PREFIX = "[Action Runner] apiRequest saveTo:";
const SAVE_KEYS = ["saveTo", "saveToDir", "fileName"];

// Path separators, characters Windows forbids in names (":" also blocks NTFS alternate data streams) and control characters.
// eslint-disable-next-line no-control-regex
const UNSAFE_NAME_CHARACTERS = /[/\\:*?"<>|\u0000-\u001f]/;
// Windows device names, also with an extension or spaces before it ("NUL .txt"). Windows reads the
// superscript digits ¹ ² ³ as digits, so "COM¹" is a device too; COM0/LPT0 are rejected to be safe.
const RESERVED_WINDOWS_NAME = /^(con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³]) *(\..*)?$/i;

function notRetryableError(message) {
  return markNotRetryable(new Error(`${ERROR_PREFIX} ${message}`));
}

/**
 * Adds the saveTo context to a file system error (one that names a `path`), keeping its `code`,
 * and marks permanent ones not retryable. Network and abort errors are returned unchanged.
 */
function toSaveError(error, targetPath) {
  if (!error || typeof error.path !== "string") {
    return error;
  }

  const saveError = new Error(`${ERROR_PREFIX} can't write "${targetPath}": ${error.message}`, { cause: error });
  saveError.code = error.code;
  return PERMANENT_FILE_ERROR_CODES.has(error.code) ? markNotRetryable(saveError) : saveError;
}

function removePartFile(partFilePath) {
  try {
    fs.rmSync(partFilePath, { force: true });
  } catch {
    // Best effort: the original error matters more than a leftover ".part" file.
  }
}

/**
 * Returns why `fileName` can't be used as a bare file name inside "saveToDir", or null when it is
 * safe. Rejects anything that could point outside the folder or that Windows can't create.
 */
function findFileNameIssue(fileName) {
  if (typeof fileName !== "string" || fileName.length === 0) {
    return '"fileName" must be a non-empty file name';
  }

  if (fileName === "." || fileName === "..") {
    return `"fileName" "${fileName}" is not a file name`;
  }

  if (UNSAFE_NAME_CHARACTERS.test(fileName)) {
    return `"fileName" "${fileName}" must be a file name only, without folders or the characters \\ / : * ? " < > |`;
  }

  if (/[. ]$/.test(fileName)) {
    return `"fileName" "${fileName}" can't end with a dot or a space`;
  }

  if (RESERVED_WINDOWS_NAME.test(fileName)) {
    return `"fileName" "${fileName}" is a reserved Windows device name`;
  }

  return null;
}

/** A whole-field placeholder may resolve to a number; anything else that is not text fails. */
function readPathValue(step, key) {
  const value = step[key];

  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  if (typeof value !== "string" || value.trim().length === 0) {
    throw notRetryableError(`"${key}" must resolve to a non-empty path or name`);
  }

  return value;
}

function hasSaveTarget(step) {
  return SAVE_KEYS.some((key) => step[key] !== undefined);
}

function resolvePathField(step, key) {
  return resolveFileStepTarget(step, key, ERROR_PREFIX, readPathValue(step, key));
}

function resolveDirectoryTarget(step) {
  const directoryTarget = resolvePathField(step, "saveToDir");
  const fileName = readPathValue(step, "fileName");
  const nameIssue = findFileNameIssue(fileName);

  if (nameIssue) {
    throw notRetryableError(nameIssue);
  }

  // A WSL folder is joined with POSIX rules; the name rules above already refuse separators.
  const pathModule = directoryTarget.kind === "wsl" ? path.posix : path;
  const directoryPath = directoryTarget.path;
  const targetPath = pathModule.resolve(directoryPath, fileName);
  if (pathModule.dirname(targetPath) !== directoryPath) {
    throw notRetryableError(`"fileName" "${fileName}" must stay inside "saveToDir"`);
  }

  return { ...directoryTarget, path: targetPath };
}

function assertNotDirectory(targetPath) {
  let stats;
  try {
    stats = fs.statSync(targetPath);
  } catch {
    return;
  }

  if (stats.isDirectory()) {
    throw notRetryableError(`target "${targetPath}" is an existing folder`);
  }
}

/**
 * Returns { path, target } for the file the response is saved to (`path` is what logs and storeAs
 * show; `target` is a Windows or WSL target, see wsl/wslPaths.js), or null when the step has no save
 * option. Errors here are config mistakes, so they are marked not retryable. A WSL target that is a
 * folder is only found when saving (inside WSL), and fails then without retries.
 */
function resolveSaveTarget(step) {
  if (!hasSaveTarget(step)) {
    return null;
  }

  const target = step.saveTo !== undefined ? resolvePathField(step, "saveTo") : resolveDirectoryTarget(step);

  if (target.kind !== "wsl") {
    assertNotDirectory(target.path);
  }
  return { path: displayPath(target), target };
}

/**
 * A short random ".part" name in the target's folder. It doesn't repeat the target's name, so a
 * long (but valid) file name can't push the part file past the file name length limit.
 */
function buildPartFilePath(targetPath) {
  return path.join(path.dirname(targetPath), `.${crypto.randomBytes(8).toString("hex")}.part`);
}

/**
 * Saves `response.body` to the target from resolveSaveTarget and resolves to { path, bytes }.
 * A WSL target is downloaded to a local temporary file first, then moved into WSL in one go, so a
 * network error never reaches WSL and the target only changes when every byte arrived. `timeoutMs`
 * (the step's "timeout") also limits that move into WSL, on its own.
 */
async function saveResponseToFile(response, saveTarget, { timeoutMs } = {}) {
  if (saveTarget.target.kind !== "wsl") {
    return saveResponseToNativeFile(response, saveTarget.target.path);
  }

  const localPath = path.join(os.tmpdir(), `shellforge-download-${crypto.randomBytes(8).toString("hex")}`);
  try {
    // Errors name the user's path, not the temporary file.
    const { bytes } = await saveResponseToNativeFile(response, localPath, saveTarget.path);
    await saveLocalFileInWsl(localPath, bytes, saveTarget.target, ERROR_PREFIX, { timeoutMs }).catch((error) => {
      throw toWslSaveError(error, saveTarget.path);
    });
    return { path: saveTarget.path, bytes };
  } finally {
    removePartFile(localPath);
  }
}

/** Same wrapping as toSaveError for an error with a file `code` from WSL. */
function toWslSaveError(error, shownPath) {
  if (typeof error.code !== "string") {
    return error;
  }
  const saveError = new Error(`${ERROR_PREFIX} can't write "${shownPath}": ${error.message}`, { cause: error });
  saveError.code = error.code;
  return PERMANENT_FILE_ERROR_CODES.has(error.code) ? markNotRetryable(saveError) : saveError;
}

/**
 * Streams `response.body` into `targetPath` (overwriting it) and resolves to { path, bytes }.
 * A null body (e.g. 204) writes an empty file. On any error the ".part" file is removed and an
 * existing target is left as it was. File errors are reported with `shownPath` (the target path by
 * default; see toSaveError).
 */
async function saveResponseToNativeFile(response, targetPath, shownPath = targetPath) {
  try {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  } catch (error) {
    // Release the unread download before failing.
    await response.body?.cancel().catch(() => {});
    throw toSaveError(error, shownPath);
  }

  const partFilePath = buildPartFilePath(targetPath);

  try {
    const source = response.body ? Readable.fromWeb(response.body) : Readable.from([]);
    await pipeline(source, fs.createWriteStream(partFilePath));
    fs.renameSync(partFilePath, targetPath);
  } catch (error) {
    removePartFile(partFilePath);
    throw toSaveError(error, shownPath);
  }

  return { path: targetPath, bytes: fs.statSync(targetPath).size };
}

module.exports = {
  SAVE_KEYS,
  findFileNameIssue,
  hasSaveTarget,
  resolveSaveTarget,
  saveResponseToFile,
};

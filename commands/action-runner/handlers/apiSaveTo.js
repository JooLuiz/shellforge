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
 * or timed-out download never leaves a half-written target behind.
 * Not in this file: Sending the request (apiRequestHandler.js) and config validation (apiRequestValidator.js).
 * Key dependencies: Node.js crypto, fs, path and stream modules, stepRetry.markNotRetryable.
 * See also: action-runner/handlers/apiRequestHandler.js, action-runner/handlers/writeFileHandler.js
 */

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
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

function resolveDirectoryTarget(step) {
  const directoryPath = path.resolve(readPathValue(step, "saveToDir"));
  const fileName = readPathValue(step, "fileName");
  const nameIssue = findFileNameIssue(fileName);

  if (nameIssue) {
    throw notRetryableError(nameIssue);
  }

  const targetPath = path.resolve(directoryPath, fileName);
  if (path.dirname(targetPath) !== directoryPath) {
    throw notRetryableError(`"fileName" "${fileName}" must stay inside "saveToDir"`);
  }

  return targetPath;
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
 * Returns the absolute file path the response is saved to, or null when the step has no save
 * option. Errors here are config mistakes, so they are marked not retryable.
 */
function resolveSaveTarget(step) {
  if (!hasSaveTarget(step)) {
    return null;
  }

  const targetPath = step.saveTo !== undefined ? path.resolve(readPathValue(step, "saveTo")) : resolveDirectoryTarget(step);

  assertNotDirectory(targetPath);
  return targetPath;
}

/**
 * A short random ".part" name in the target's folder. It doesn't repeat the target's name, so a
 * long (but valid) file name can't push the part file past the file name length limit.
 */
function buildPartFilePath(targetPath) {
  return path.join(path.dirname(targetPath), `.${crypto.randomBytes(8).toString("hex")}.part`);
}

/**
 * Streams `response.body` into `targetPath` (overwriting it) and resolves to { path, bytes }.
 * A null body (e.g. 204) writes an empty file. On any error the ".part" file is removed and an
 * existing target is left as it was. File errors are reported with the target path (see toSaveError).
 */
async function saveResponseToFile(response, targetPath) {
  try {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  } catch (error) {
    // Release the unread download before failing.
    await response.body?.cancel().catch(() => {});
    throw toSaveError(error, targetPath);
  }

  const partFilePath = buildPartFilePath(targetPath);

  try {
    const source = response.body ? Readable.fromWeb(response.body) : Readable.from([]);
    await pipeline(source, fs.createWriteStream(partFilePath));
    fs.renameSync(partFilePath, targetPath);
  } catch (error) {
    removePartFile(partFilePath);
    throw toSaveError(error, targetPath);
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

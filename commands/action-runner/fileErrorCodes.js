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
 * Role: File system error codes that come back on every attempt, so a step retry can't fix them.
 * Not in this file: Wrapping errors (handlers/pathStepErrors.js, handlers/apiSaveTo.js) and retries (stepRetry.js).
 * Key dependencies: none.
 * See also: action-runner/stepRetry.js
 */

// Wrong path shape. Permission and lock errors (EACCES, EPERM, EBUSY) stay retryable: on Windows
// they are often temporary, e.g. an antivirus scan or an editor holding the file.
const PERMANENT_FILE_ERROR_CODES = new Set(["ENOTDIR", "EISDIR", "ENAMETOOLONG", "EEXIST", "EINVAL"]);

// fs.cp errors about the source/destination shape (file onto a folder, folder into itself, ...).
const PERMANENT_COPY_ERROR_CODES = new Set([
  "ERR_FS_CP_DIR_TO_NON_DIR",
  "ERR_FS_CP_NON_DIR_TO_DIR",
  "ERR_FS_CP_EINVAL",
  "ERR_FS_EISDIR",
  "ERR_FS_CP_SYMLINK_TO_SUBDIRECTORY",
  "ERR_FS_CP_UNKNOWN",
]);

function isPermanentFileError(error) {
  return Boolean(error) && (PERMANENT_FILE_ERROR_CODES.has(error.code) || PERMANENT_COPY_ERROR_CODES.has(error.code));
}

module.exports = {
  PERMANENT_FILE_ERROR_CODES,
  PERMANENT_COPY_ERROR_CODES,
  isPermanentFileError,
};

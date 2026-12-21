/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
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

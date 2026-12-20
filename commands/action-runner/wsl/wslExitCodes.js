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
 * Role: The exit codes the WSL scripts use to report a file system problem, their Node.js error
 * codes, and the POSIX sh prelude every script starts with ("fail" and "fail_with_message").
 * Codes 90-98 avoid the ones sh and wsl.exe use themselves (1, 2, 126, 127, 128+).
 * Not in this file: Running scripts (wslRunner.js) and turning results into errors (wslErrors.js).
 * Key dependencies: none.
 * See also: action-runner/fileErrorCodes.js (which codes are retried)
 */

const WSL_EXIT_CODES = Object.freeze({
  ENOENT: 90,
  ENOTDIR: 91,
  EISDIR: 92,
  EEXIST: 93,
  ENOTEMPTY: 94,
  EACCES: 95,
  // A config problem the script refused (protected path, a link onto a real folder): not retried.
  REFUSED: 96,
  // A tool the script needs is missing in the distro: not retried.
  MISSING_TOOL: 97,
  // A copy whose source and destination don't fit (stderr starts with the ERR_FS_CP_* code).
  COPY_SHAPE: 98,
});

const ERROR_CODE_BY_EXIT_CODE = new Map(
  ["ENOENT", "ENOTDIR", "EISDIR", "EEXIST", "ENOTEMPTY", "EACCES"].map((code) => [WSL_EXIT_CODES[code], code])
);

// LC_ALL=C keeps tool messages in English, so fail_with_message can map them.
const SCRIPT_PRELUDE = `LC_ALL=C
export LC_ALL
fail() {
  fail_code="$1"
  shift
  printf '%s\\n' "$*" >&2
  exit "$fail_code"
}
fail_with_message() {
  case "$1" in
    *"No such file or directory"*) fail ${WSL_EXIT_CODES.ENOENT} "$1" ;;
    *"Not a directory"*) fail ${WSL_EXIT_CODES.ENOTDIR} "$1" ;;
    *"Is a directory"*) fail ${WSL_EXIT_CODES.EISDIR} "$1" ;;
    *"File exists"*) fail ${WSL_EXIT_CODES.EEXIST} "$1" ;;
    *"Directory not empty"*) fail ${WSL_EXIT_CODES.ENOTEMPTY} "$1" ;;
    *"Permission denied"*|*"Operation not permitted"*) fail ${WSL_EXIT_CODES.EACCES} "$1" ;;
    *) fail 1 "$1" ;;
  esac
}
`;

/** Builds a script from the prelude and the step's own lines. */
function buildScript(body) {
  return `${SCRIPT_PRELUDE}${body}`;
}

module.exports = {
  WSL_EXIT_CODES,
  ERROR_CODE_BY_EXIT_CODE,
  SCRIPT_PRELUDE,
  buildScript,
};

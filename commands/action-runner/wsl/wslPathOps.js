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
 * Role: createDir and deletePath for WSL paths, run inside WSL with `mkdir -p`, `rmdir` and `rm`.
 * Same results and error codes as the Windows handlers, so their messages and retry rules apply.
 * deletePath removes a link as a link and checks the real location first (wslPathSafety.js).
 * Not in this file: Choosing Windows or WSL (the handlers), listing (wslListPaths.js), copying (wslCopyPath.js).
 * Key dependencies: wslRunner, wslErrors, wslExitCodes, wslPathSafety, pathStepErrors.
 * See also: action-runner/handlers/createDirHandler.js, action-runner/handlers/deletePathHandler.js
 */

const { runWslScript } = require("./wslRunner");
const { toWslFailure, isWslSuccess, readScriptMessage } = require("./wslErrors");
const { WSL_EXIT_CODES, buildScript } = require("./wslExitCodes");
const { DELETE_GUARD_SCRIPT, findWslDeletePathIssue } = require("./wslPathSafety");
const { displayPath } = require("./wslPaths");
const { notRetryablePathError, toPathStepError } = require("../handlers/pathStepErrors");

const CREATE_DIR_SCRIPT = buildScript(`p="$SFW_PATH"
if [ -d "$p" ]; then
  printf existed
  exit 0
fi
if [ -e "$p" ] || [ -L "$p" ]; then
  fail ${WSL_EXIT_CODES.EEXIST} "File exists"
fi
err="$(mkdir -p -- "$p" 2>&1)" || fail_with_message "$err"
printf created
`);

const DELETE_PATH_SCRIPT = buildScript(`${DELETE_GUARD_SCRIPT}p="$SFW_PATH"
if [ -L "$p" ]; then
  real_parent="$(realpath -m -- "$(dirname -- "$p")")"
  real_target="\${real_parent%/}/$(basename -- "$p")"
else
  real_target="$(realpath -m -- "$p")"
fi
guard_delete_target "$real_target"
if [ -L "$p" ]; then
  entry=link
elif [ -d "$p" ]; then
  entry=dir
elif [ -e "$p" ]; then
  entry=file
else
  fail ${WSL_EXIT_CODES.ENOENT} "path not found"
fi
if [ "$entry" = dir ] && [ "\${SFW_RECURSIVE:-0}" = 1 ]; then
  err="$(rm -r -- "$p" 2>&1)" || fail_with_message "$err"
elif [ "$entry" = dir ]; then
  [ -z "$(ls -A -- "$p" 2>/dev/null)" ] || fail ${WSL_EXIT_CODES.ENOTEMPTY} "Directory not empty"
  err="$(rmdir -- "$p" 2>&1)" || fail_with_message "$err"
else
  err="$(rm -- "$p" 2>&1)" || fail_with_message "$err"
fi
printf '%s' "$entry"
`);

function prefixFor(action) {
  return `[Action Runner] ${action}:`;
}

/** Creates the folder; returns true when it was created, false when it already existed. */
async function createDirInWsl(target, { timeoutMs } = {}) {
  const action = "createDir";
  const result = await runWslScript({
    script: CREATE_DIR_SCRIPT,
    env: { SFW_PATH: target.path },
    distro: target.distro,
    timeoutMs,
  });

  if (!isWslSuccess(result)) {
    const failure = toWslFailure(result, { prefix: prefixFor(action), distro: target.distro });
    throw toPathStepError(action, "create", displayPath(target), failure);
  }

  return result.stdout.toString("utf8") === "created";
}

/**
 * Deletes the entry at `target`. Returns its type ("file", "dir" or "link"), or null when nothing
 * was there. A protected path or a non-empty folder without `recursive` fails at once.
 */
async function deletePathInWsl(target, { recursive, timeoutMs }) {
  const action = "deletePath";
  const shownPath = displayPath(target);
  const staticIssue = findWslDeletePathIssue(target.path);

  if (staticIssue) {
    throw notRetryablePathError(action, `${staticIssue}: "${shownPath}"`);
  }

  const result = await runWslScript({
    script: DELETE_PATH_SCRIPT,
    env: { SFW_PATH: target.path, SFW_RECURSIVE: recursive ? "1" : "0" },
    distro: target.distro,
    timeoutMs,
  });

  if (isWslSuccess(result)) {
    return result.stdout.toString("utf8");
  }

  if (result.exitCode === WSL_EXIT_CODES.ENOENT && !result.spawnError) {
    return null;
  }

  if (result.exitCode === WSL_EXIT_CODES.ENOTEMPTY && !recursive) {
    throw notRetryablePathError(
      action,
      `folder is not empty: "${shownPath}" (set "recursive": true to delete it with its contents)`
    );
  }

  if (result.exitCode === WSL_EXIT_CODES.REFUSED) {
    throw notRetryablePathError(action, `${readScriptMessage(result)}: "${shownPath}"`);
  }

  const failure = toWslFailure(result, { prefix: prefixFor(action), distro: target.distro });
  throw toPathStepError(action, "delete", shownPath, failure);
}

module.exports = {
  createDirInWsl,
  deletePathInWsl,
  CREATE_DIR_SCRIPT,
  DELETE_PATH_SCRIPT,
};

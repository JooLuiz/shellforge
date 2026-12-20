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
 * Role: copyPath between two WSL paths in the same distro, run inside WSL. A folder is copied with
 * a GNU tar pipe (`--exclude` patterns matched case-insensitively against names at any depth, like
 * the Windows matcher; links kept as links; timestamps and permissions kept); a file with `cp -P`;
 * a link as a link. Same rules as the Windows copy: exact destination, `overwrite: false` refuses an
 * existing destination, a folder can't be copied into itself or onto a file.
 * Not in this file: Choosing Windows or WSL and the step options (copyPathHandler.js).
 * Key dependencies: wslRunner, wslErrors, wslExitCodes, wslPaths, pathStepErrors.
 * See also: action-runner/handlers/copyPathHandler.js
 */

const { runWslScript } = require("./wslRunner");
const { toWslFailure, isWslSuccess, readScriptMessage } = require("./wslErrors");
const { WSL_EXIT_CODES, buildScript } = require("./wslExitCodes");
const { displayPath } = require("./wslPaths");
const { notRetryablePathError, toPathStepError } = require("../handlers/pathStepErrors");

const ACTION = "copyPath";
const SOURCE_NOT_FOUND = "source not found";
const { ENOENT, REFUSED, COPY_SHAPE, MISSING_TOOL } = WSL_EXIT_CODES;

// Top-level names are passed to tar one by one (from find), so an exclude pattern never matches the
// source folder itself. They start with "./", so tar never reads a name like "--checkpoint-action=..."
// as an option (unanchored --exclude patterns still match "./name"). Each side of the pipe writes to
// the status file when it fails.
const COPY_PATH_SCRIPT = buildScript(`src="$SFW_FROM"
dst="$SFW_TO"
if [ -L "$src" ]; then
  kind=link
elif [ -d "$src" ]; then
  kind=dir
elif [ -e "$src" ]; then
  kind=file
else
  fail ${ENOENT} "${SOURCE_NOT_FOUND}"
fi
if [ "\${SFW_OVERWRITE:-1}" = 0 ] && { [ -e "$dst" ] || [ -L "$dst" ]; }; then
  fail ${REFUSED} "destination already exists: \\"$SFW_SHOWN_TO\\" (\\"overwrite\\" is false)"
fi
err="$(mkdir -p -- "$(dirname -- "$dst")" 2>&1)" || fail_with_message "$err"
case "$kind" in
  link)
    if [ ! -L "$dst" ] && [ -e "$dst" ]; then
      fail ${REFUSED} "can't replace \\"$SFW_SHOWN_TO\\" with a link: it is a file or folder"
    fi
    if [ -L "$dst" ]; then
      rm -f -- "$dst"
    fi
    err="$(cp -P -- "$src" "$dst" 2>&1)" || fail_with_message "$err"
    ;;
  file)
    if [ -d "$dst" ]; then
      fail ${COPY_SHAPE} "ERR_FS_CP_NON_DIR_TO_DIR: cannot overwrite a folder with a file"
    fi
    err="$(cp -P --preserve=mode,timestamps -- "$src" "$dst" 2>&1)" || fail_with_message "$err"
    ;;
  dir)
    if [ -e "$dst" ] && [ ! -d "$dst" ]; then
      fail ${COPY_SHAPE} "ERR_FS_CP_DIR_TO_NON_DIR: cannot overwrite a file with a folder"
    fi
    src_real="$(realpath -m -- "$src")"
    dst_real="$(realpath -m -- "$dst")"
    case "$dst_real/" in
      "$src_real"/*) fail ${COPY_SHAPE} "ERR_FS_CP_EINVAL: cannot copy a folder into itself" ;;
    esac
    command -v tar >/dev/null 2>&1 || fail ${MISSING_TOOL} "tar is not installed in this WSL distro (needed to copy folders)"
    err="$(mkdir -p -- "$dst" 2>&1)" || fail_with_message "$err"
    set --
    if [ -n "\${SFW_EXCLUDE:-}" ]; then
      while IFS= read -r pattern; do
        [ -n "$pattern" ] && set -- "$@" "--exclude=$pattern"
      done <<SFW_EXCLUDE_END
$SFW_EXCLUDE
SFW_EXCLUDE_END
    fi
    status_file="$(mktemp)" || fail 1 "can't create a temporary file"
    (cd "$src" && find . -mindepth 1 -maxdepth 1 -printf './%P\\0' | tar -cf - --no-wildcards-match-slash --ignore-case --wildcards "$@" --null -T - || echo read >"$status_file") |
      (cd "$dst" && tar -xpf - || echo write >>"$status_file")
    copy_failure="$(cat -- "$status_file")"
    rm -f -- "$status_file"
    [ -z "$copy_failure" ] || fail 1 "folder copy failed ($copy_failure)"
    ;;
esac
printf '%s' "$kind"
`);

// tar reads these as pattern syntax; the Windows matcher treats them as plain characters.
const TAR_PATTERN_LITERALS = /[[\]\\]/g;

function toTarPattern(pattern) {
  return pattern.replace(TAR_PATTERN_LITERALS, "\\$&");
}

/**
 * Copies `fromTarget` to `toTarget` (both WSL paths, same distro). Returns the source type
 * ("file", "dir" or "link"). Errors use the Windows handler's messages and retry rules.
 */
async function copyPathInWsl(fromTarget, toTarget, { exclude, overwrite, distro, timeoutMs }) {
  const shownFrom = displayPath(fromTarget);
  const shownTo = displayPath(toTarget);

  const result = await runWslScript({
    script: COPY_PATH_SCRIPT,
    env: {
      SFW_FROM: fromTarget.path,
      SFW_TO: toTarget.path,
      SFW_SHOWN_TO: shownTo,
      SFW_OVERWRITE: overwrite ? "1" : "0",
      SFW_EXCLUDE: exclude.map(toTarPattern).join("\n"),
    },
    distro,
    timeoutMs,
  });

  if (isWslSuccess(result)) {
    return result.stdout.toString("utf8");
  }

  if (!result.spawnError && result.exitCode === ENOENT && result.stderr.includes(SOURCE_NOT_FOUND)) {
    // Retryable: the source may appear later (same as Windows).
    throw new Error(`[Action Runner] ${ACTION}: source not found: "${shownFrom}"`);
  }

  if (!result.spawnError && result.exitCode === REFUSED) {
    throw notRetryablePathError(ACTION, readScriptMessage(result));
  }

  const failure = toWslFailure(result, { prefix: `[Action Runner] ${ACTION}:`, distro });
  throw toPathStepError(ACTION, "copy to", shownTo, failure);
}

module.exports = {
  copyPathInWsl,
  toTarPattern,
  COPY_PATH_SCRIPT,
};

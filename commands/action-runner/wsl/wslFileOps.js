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
 * Role: File reads and writes on WSL paths, run inside WSL: readFile (bytes via stdout), writeFile
 * (content via stdin, "append" and "backupIfExists"), the type check behind ifElse fileExists /
 * dirExists, and saving a downloaded file (a local file streamed in, renamed into place only when
 * every byte arrived).
 * Not in this file: Choosing Windows or WSL (the handlers) and the download itself (apiSaveTo.js).
 * Key dependencies: Node.js crypto and fs modules, wslRunner, wslErrors, wslExitCodes.
 * See also: action-runner/handlers/readFileHandler.js, action-runner/handlers/writeFileHandler.js
 */

const crypto = require("node:crypto");
const fs = require("node:fs");
const { runWslScript } = require("./wslRunner");
const { toWslFailure, isWslSuccess } = require("./wslErrors");
const { WSL_EXIT_CODES, buildScript } = require("./wslExitCodes");

const { ENOENT, EISDIR, EACCES } = WSL_EXIT_CODES;

// A missing file (or a parent that is a file) counts as missing, like readFile on Windows.
const READ_FILE_SCRIPT = buildScript(`p="$SFW_PATH"
if [ -d "$p" ]; then
  fail ${EISDIR} "Is a directory"
fi
if [ ! -e "$p" ]; then
  fail ${ENOENT} "No such file or directory"
fi
if [ ! -r "$p" ]; then
  fail ${EACCES} "Permission denied"
fi
cat -- "$p" || fail 1 "read failed"
`);

const WRITE_FILE_SCRIPT = buildScript(`p="$SFW_PATH"
err="$(mkdir -p -- "$(dirname -- "$p")" 2>&1)" || fail_with_message "$err"
if [ -d "$p" ]; then
  fail ${EISDIR} "Is a directory"
fi
if [ -n "\${SFW_BACKUP:-}" ] && [ -e "$p" ]; then
  err="$(mv -- "$p" "$SFW_BACKUP" 2>&1)" || fail_with_message "$err"
  printf backup
fi
if [ "\${SFW_APPEND:-0}" = 1 ]; then
  cat >>"$p" || fail 1 "write failed"
else
  cat >"$p" || fail 1 "write failed"
fi
`);

// The part file is only renamed into place when its size matches what was sent.
const SAVE_FILE_SCRIPT = buildScript(`p="$SFW_PATH"
dir="$(dirname -- "$p")"
err="$(mkdir -p -- "$dir" 2>&1)" || fail_with_message "$err"
if [ -d "$p" ]; then
  fail ${EISDIR} "Is a directory"
fi
part="$dir/.$SFW_PART_NAME.part"
if ! cat >"$part"; then
  rm -f -- "$part"
  fail 1 "write failed"
fi
written="$(wc -c <"$part" | tr -d ' ')"
if [ "$written" != "$SFW_BYTES" ]; then
  rm -f -- "$part"
  fail 1 "incomplete write ($written of $SFW_BYTES bytes)"
fi
err="$(mv -f -- "$part" "$p" 2>&1)" || {
  rm -f -- "$part"
  fail_with_message "$err"
}
`);

const PATH_TYPE_SCRIPT = buildScript(`p="$SFW_PATH"
if [ -f "$p" ]; then
  printf file
elif [ -d "$p" ]; then
  printf dir
else
  printf none
fi
`);

/** Reads the file; resolves to a Buffer, or null when it is missing. Throws a coded or WSL error. */
async function readFileInWsl(target, prefix, { timeoutMs } = {}) {
  const result = await runWslScript({
    script: READ_FILE_SCRIPT,
    env: { SFW_PATH: target.path },
    distro: target.distro,
    timeoutMs,
  });

  if (isWslSuccess(result)) {
    return result.stdout;
  }
  if (!result.spawnError && result.exitCode === ENOENT) {
    return null;
  }
  throw toWslFailure(result, { prefix, distro: target.distro });
}

/** Writes `content` (text) to the file; resolves to true when an existing file was moved to `backupPath`. */
async function writeFileInWsl(target, content, { append, backupPath, timeoutMs }, prefix) {
  const env = { SFW_PATH: target.path, SFW_APPEND: append ? "1" : "0" };
  if (backupPath) {
    env.SFW_BACKUP = backupPath;
  }

  const result = await runWslScript({
    script: WRITE_FILE_SCRIPT,
    env,
    distro: target.distro,
    input: Buffer.from(content, "utf8"),
    timeoutMs,
  });

  if (!isWslSuccess(result)) {
    throw toWslFailure(result, { prefix, distro: target.distro });
  }
  return result.stdout.toString("utf8") === "backup";
}

/** "file", "dir" or null for `target` (links followed, like fs.statSync). */
async function readPathTypeInWsl(target, prefix) {
  const result = await runWslScript({ script: PATH_TYPE_SCRIPT, env: { SFW_PATH: target.path }, distro: target.distro });

  if (!isWslSuccess(result)) {
    throw toWslFailure(result, { prefix, distro: target.distro });
  }

  const type = result.stdout.toString("utf8");
  return type === "file" || type === "dir" ? type : null;
}

/**
 * Moves the local file `sourcePath` (`bytes` long) into `target` inside WSL. The target only changes
 * when every byte arrived. Throws a coded or WSL error.
 */
async function saveLocalFileInWsl(sourcePath, bytes, target, prefix, { timeoutMs } = {}) {
  const result = await runWslScript({
    script: SAVE_FILE_SCRIPT,
    env: { SFW_PATH: target.path, SFW_BYTES: String(bytes), SFW_PART_NAME: crypto.randomBytes(8).toString("hex") },
    distro: target.distro,
    input: fs.createReadStream(sourcePath),
    timeoutMs,
  });

  if (!isWslSuccess(result)) {
    throw toWslFailure(result, { prefix, distro: target.distro });
  }
}

module.exports = {
  readFileInWsl,
  writeFileInWsl,
  readPathTypeInWsl,
  saveLocalFileInWsl,
  READ_FILE_SCRIPT,
  WRITE_FILE_SCRIPT,
  SAVE_FILE_SCRIPT,
  PATH_TYPE_SCRIPT,
};

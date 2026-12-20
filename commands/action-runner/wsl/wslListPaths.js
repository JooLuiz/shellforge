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
 * Role: listPaths for WSL paths. GNU find (inside WSL) walks the folder and prints every entry;
 * name, type and "contains" filtering happen here with the same matcher as on Windows, so results
 * match listPathsWalk.js: links are reported by what they point to but never walked into, broken
 * links and special files are left out, unreadable subfolders are skipped (reported via onSkip).
 * A linked folder is not searched for "contains" (find doesn't follow links below the root).
 * Not in this file: Step options and storing (listPathsHandler.js).
 * Key dependencies: Node.js path module, wslRunner, wslErrors, wslExitCodes, nameMatcher, listPathsWalk.
 * See also: action-runner/handlers/listPathsWalk.js
 */

const path = require("node:path");
const { runWslScript } = require("./wslRunner");
const { toWslFailure, isWslSuccess } = require("./wslErrors");
const { WSL_EXIT_CODES, buildScript } = require("./wslExitCodes");
const { formatWslPath } = require("./wslPaths");
const { buildNameMatcher } = require("../nameMatcher");
const { compareRelativePaths } = require("../handlers/listPathsWalk");

// -H follows the root when it is a link (like readdir on Windows), never links below it.
// Records: "E<TAB>type<TAB>target type<TAB>relative path" and "C<TAB>target type<TAB>relative path", NUL-ended.
const LIST_PATHS_SCRIPT = buildScript(`p="$SFW_PATH"
if [ ! -e "$p" ]; then
  fail ${WSL_EXIT_CODES.ENOENT} "No such file or directory"
fi
if [ ! -d "$p" ]; then
  fail ${WSL_EXIT_CODES.ENOTDIR} "Not a directory"
fi
if [ ! -r "$p" ] || [ ! -x "$p" ]; then
  fail ${WSL_EXIT_CODES.EACCES} "Permission denied"
fi
if [ -n "\${SFW_MAX_DEPTH:-}" ]; then
  find -H "$p" -mindepth 1 -maxdepth "$SFW_MAX_DEPTH" -printf 'E\\t%y\\t%Y\\t%P\\0' || :
else
  find -H "$p" -mindepth 1 -printf 'E\\t%y\\t%Y\\t%P\\0' || :
fi
if [ -n "\${SFW_CONTAINS:-}" ] && [ -n "\${SFW_MAX_DEPTH:-}" ]; then
  find -H "$p" -mindepth 2 -maxdepth "$((SFW_MAX_DEPTH + 1))" -name "$SFW_CONTAINS" -printf 'C\\t%Y\\t%P\\0' 2>/dev/null || :
elif [ -n "\${SFW_CONTAINS:-}" ]; then
  find -H "$p" -mindepth 2 -name "$SFW_CONTAINS" -printf 'C\\t%Y\\t%P\\0' 2>/dev/null || :
fi
`);

// find -name treats these as pattern characters; "contains" is one exact name.
const FIND_PATTERN_CHARACTERS = /[[\]\\*?]/g;

const TYPE_BY_FIND_LETTER = { d: "dir", f: "file" };

/** "dir", "file" or null (broken link, link loop, socket, device, ...). */
function readEntryType(typeLetter, targetTypeLetter) {
  const letter = typeLetter === "l" ? targetTypeLetter : typeLetter;
  return TYPE_BY_FIND_LETTER[letter] ?? null;
}

/** Splits the NUL-ended records into entries and the folders that hold `contains`. */
function parseRecords(stdout) {
  const entries = [];
  const containingFolders = new Set();

  for (const record of stdout.toString("utf8").split("\0")) {
    if (record.startsWith("E\t")) {
      const [, typeLetter, targetTypeLetter, ...rest] = record.split("\t");
      entries.push({ relativePath: rest.join("\t"), type: readEntryType(typeLetter, targetTypeLetter) });
    } else if (record.startsWith("C\t")) {
      const [, targetTypeLetter, ...rest] = record.split("\t");
      // Like fs.existsSync: a broken link doesn't count.
      if (targetTypeLetter !== "N" && targetTypeLetter !== "L") {
        containingFolders.add(path.posix.dirname(rest.join("\t")));
      }
    }
  }

  return { entries, containingFolders };
}

function buildEntryFilter({ pattern, type, contains, caseSensitive }, containingFolders) {
  const matchesName = buildNameMatcher(pattern, caseSensitive);

  return (entry) =>
    entry.type !== null &&
    matchesName(path.posix.basename(entry.relativePath)) &&
    (type === "any" || entry.type === type) &&
    (contains === null || (entry.type === "dir" && containingFolders.has(entry.relativePath)));
}

/** The entry in the user's form: "/" paths stay POSIX, "\\wsl.localhost\..." paths use "\". */
function toListEntry(target, { relativePath, type }) {
  const shownRelativePath = target.style === "unc" ? relativePath.replace(/\//g, "\\") : relativePath;
  return {
    path: formatWslPath(target, path.posix.join(target.path, relativePath)),
    name: path.posix.basename(relativePath),
    type,
    relativePath: shownRelativePath,
  };
}

// find's own messages (LC_ALL=C keeps the prefix stable); other lines are e.g. wsl.exe warnings.
const FIND_MESSAGE = /^find: /;

function reportSkippedFolders(stderr, onSkip) {
  stderr
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => FIND_MESSAGE.test(line))
    .forEach((line) => onSkip(line));
}

/**
 * Lists `target` like walkFolder. Resolves to the entries, or to null when the folder is missing.
 * Other problems (a file instead of a folder, no access, WSL errors) throw an Error with `code`
 * (or a final WSL error) for the handler to wrap. `options.timeoutMs` limits the run inside WSL.
 */
async function listPathsInWsl(target, options, onSkip) {
  const env = { SFW_PATH: target.path };
  if (Number.isFinite(options.maxDepth)) {
    env.SFW_MAX_DEPTH = String(options.maxDepth);
  }
  if (options.contains !== null) {
    env.SFW_CONTAINS = options.contains.replace(FIND_PATTERN_CHARACTERS, "\\$&");
  }

  const result = await runWslScript({
    script: LIST_PATHS_SCRIPT,
    env,
    distro: target.distro,
    timeoutMs: options.timeoutMs,
  });

  if (!isWslSuccess(result)) {
    if (result.exitCode === WSL_EXIT_CODES.ENOENT && !result.spawnError) {
      return null;
    }
    throw toWslFailure(result, { prefix: "[Action Runner] listPaths:", distro: target.distro });
  }

  reportSkippedFolders(result.stderr, onSkip);
  const { entries, containingFolders } = parseRecords(result.stdout);
  const isMatch = buildEntryFilter(options, containingFolders);

  // Sorted in the shown form ("\" for UNC paths), like the Windows walk.
  return entries
    .filter(isMatch)
    .map((entry) => toListEntry(target, entry))
    .sort(compareRelativePaths);
}

module.exports = {
  listPathsInWsl,
  parseRecords,
  LIST_PATHS_SCRIPT,
};

/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Walks a folder for listPaths and returns the matching entries, sorted by relative path.
 * Links and junctions are reported by what they point to but never walked into (no cycles);
 * broken links and special files are left out.
 * Not in this file: Step options, missing-folder handling and storing (listPathsHandler.js).
 * Key dependencies: Node.js fs and path modules, nameMatcher.
 * See also: action-runner/handlers/listPathsHandler.js, action-runner/nameMatcher.js
 */

const fs = require("node:fs");
const path = require("node:path");
const { buildNameMatcher } = require("../nameMatcher");

/** "file", "dir", or null for a broken link or a special file (socket, device). */
function classifyEntry(dirent, fullPath) {
  if (dirent.isDirectory()) {
    return "dir";
  }
  if (dirent.isFile()) {
    return "file";
  }
  if (!dirent.isSymbolicLink()) {
    return null;
  }

  try {
    const targetStats = fs.statSync(fullPath);
    if (targetStats.isDirectory()) {
      return "dir";
    }
    return targetStats.isFile() ? "file" : null;
  } catch {
    return null;
  }
}

function buildEntryFilter({ pattern, type, contains, caseSensitive }) {
  const matchesName = buildNameMatcher(pattern, caseSensitive);

  return (name, entryType, fullPath) => {
    if (!matchesName(name)) {
      return false;
    }
    if (type !== "any" && entryType !== type) {
      return false;
    }
    if (contains === null) {
      return true;
    }
    // Like `-e`: a ".git" file (worktree) counts as well as a ".git" folder.
    return entryType === "dir" && fs.existsSync(path.join(fullPath, contains));
  };
}

function compareRelativePaths(left, right) {
  const leftKey = left.relativePath.toLowerCase();
  const rightKey = right.relativePath.toLowerCase();
  if (leftKey !== rightKey) {
    return leftKey < rightKey ? -1 : 1;
  }
  if (left.relativePath === right.relativePath) {
    return 0;
  }
  return left.relativePath < right.relativePath ? -1 : 1;
}

/**
 * Returns `{ path, name, type, relativePath }` for every matching entry under `rootPath`.
 * Depth 1 is the root's own entries; folders are walked while depth < maxDepth.
 * Reading the root can throw (the caller decides); an unreadable subfolder calls `onSkip` instead.
 */
function walkFolder(rootPath, options, onSkip) {
  const { maxDepth } = options;
  const isMatch = buildEntryFilter(options);
  const entries = [];

  const visit = (folderPath, depth) => {
    let dirents;
    try {
      dirents = fs.readdirSync(folderPath, { withFileTypes: true });
    } catch (error) {
      if (folderPath === rootPath) {
        throw error;
      }
      onSkip(folderPath, error);
      return;
    }

    for (const dirent of dirents) {
      const fullPath = path.join(folderPath, dirent.name);
      const entryType = classifyEntry(dirent, fullPath);

      if (entryType === null) {
        continue;
      }

      if (isMatch(dirent.name, entryType, fullPath)) {
        entries.push({ path: fullPath, name: dirent.name, type: entryType, relativePath: path.relative(rootPath, fullPath) });
      }

      if (entryType === "dir" && !dirent.isSymbolicLink() && depth < maxDepth) {
        visit(fullPath, depth + 1);
      }
    }
  };

  visit(rootPath, 1);
  return entries.sort(compareRelativePaths);
}

module.exports = {
  walkFolder,
  compareRelativePaths,
};

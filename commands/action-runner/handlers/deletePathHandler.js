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
 * Role: "deletePath" step: deletes a file, a link or a folder ("recursive" for one with contents).
 * The path must be a full path (drive letter or \\server\share) and not a protected folder
 * (pathSafety.js). A link or junction is removed as a link: the folder it points to is never touched.
 * Not in this file: Validation (pathStepValidators.js) and the protected-folder rules (pathSafety.js).
 * Key dependencies: Node.js fs and path modules, pathSafety, pathStepErrors.
 * See also: action-runner/handlers/createDirHandler.js
 */

const fs = require("node:fs");
const path = require("node:path");
const { findProtectedPathIssue, isFullyQualifiedPath } = require("../pathSafety");
const { notRetryablePathError, toPathStepError } = require("./pathStepErrors");

const ACTION = "deletePath";
// Same meaning as readFile: only these mean "nothing is there".
const MISSING_PATH_CODES = new Set(["ENOENT", "ENOTDIR"]);

/** Checks the target before touching it; every problem here is a config error, not retried. */
function resolveDeleteTarget(rawPath) {
  if (typeof rawPath !== "string" || rawPath.trim().length === 0) {
    throw notRetryablePathError(ACTION, '"path" must be a non-empty path');
  }

  if (!isFullyQualifiedPath(rawPath)) {
    throw notRetryablePathError(
      ACTION,
      `"path" must be a full path with a drive letter or \\\\server\\share: "${rawPath}"`
    );
  }

  const targetPath = path.resolve(rawPath);
  const protectedIssue = findProtectedPathIssue(targetPath);

  if (protectedIssue) {
    throw notRetryablePathError(ACTION, `${protectedIssue}: "${targetPath}"`);
  }

  return targetPath;
}

/** "file", "dir", "link" (symlink or junction, not followed) or null when nothing is there. */
function readEntryType(targetPath) {
  try {
    const stats = fs.lstatSync(targetPath);
    if (stats.isSymbolicLink()) {
      return "link";
    }
    return stats.isDirectory() ? "dir" : "file";
  } catch (error) {
    if (MISSING_PATH_CODES.has(error.code)) {
      return null;
    }
    throw toPathStepError(ACTION, "read", targetPath, error);
  }
}

function removeEntry(targetPath, entryType, recursive) {
  try {
    if (entryType === "dir" && !recursive) {
      fs.rmdirSync(targetPath);
      return;
    }

    // A link is unlinked (rmSync uses lstat), so its target folder survives.
    fs.rmSync(targetPath, { recursive: entryType === "dir", force: false });
  } catch (error) {
    if (error.code === "ENOTEMPTY" && !recursive) {
      throw notRetryablePathError(
        ACTION,
        `folder is not empty: "${targetPath}" (set "recursive": true to delete it with its contents)`
      );
    }
    throw toPathStepError(ACTION, "delete", targetPath, error);
  }
}

function storeResult(step, runtimeContext, logInfo, result) {
  if (typeof step.storeAs === "string" && step.storeAs.length > 0) {
    runtimeContext[step.storeAs] = result;
    logInfo(`Stored delete result in context.${step.storeAs}`);
  }
}

async function handleDeletePath(_resources, step, logInfo, runtimeContext) {
  const targetPath = resolveDeleteTarget(step.path);
  const entryType = readEntryType(targetPath);

  if (entryType === null) {
    if (step.optional !== true) {
      throw new Error(`[Action Runner] ${ACTION}: path not found: "${targetPath}"`);
    }

    logInfo(`Nothing to delete, path not found: ${targetPath}`);
    storeResult(step, runtimeContext, logInfo, { path: targetPath, deleted: false, type: null });
    return null;
  }

  removeEntry(targetPath, entryType, step.recursive === true);
  logInfo(`Deleted ${entryType} ${targetPath}`);
  storeResult(step, runtimeContext, logInfo, { path: targetPath, deleted: true, type: entryType });

  return null;
}

module.exports = {
  handleDeletePath,
  resolveDeleteTarget,
};

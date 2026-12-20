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
 * Role: "copyPath" step: copies a file or a whole folder to the exact destination path "to"
 * (like `cp -a from/. to/`), skipping entries whose name matches "exclude" (e.g. node_modules).
 * Links and junctions are copied as links (handlers/copyLinks.js). A folder copy is not atomic:
 * a failure can leave a partial copy behind.
 * Not in this file: Validation (pathStepValidators.js, retryValidator.js) and name matching (nameMatcher.js).
 * Key dependencies: Node.js fs (cpSync) and path modules, nameMatcher, pathStepErrors.
 * See also: action-runner/handlers/listPathsHandler.js
 */

const fs = require("node:fs");
const path = require("node:path");
const { buildAnyNameMatcher, hasPathSeparator } = require("../nameMatcher");
const { resolveStepPath, notRetryablePathError, toPathStepError } = require("./pathStepErrors");
const { copyLinkEntry } = require("./copyLinks");

const ACTION = "copyPath";

/** Patterns may come from templates, so they are checked again once resolved. */
function readExcludePatterns(step) {
  if (step.exclude === undefined) {
    return [];
  }

  const isNameList =
    Array.isArray(step.exclude) &&
    step.exclude.every(
      (pattern) =>
        typeof pattern === "string" && pattern.length > 0 && pattern === pattern.trim() && !hasPathSeparator(pattern)
    );

  if (!isNameList) {
    throw notRetryablePathError(
      ACTION,
      '"exclude" must be a list of file or folder names (no "/", "\\" or surrounding spaces)'
    );
  }

  return step.exclude;
}

/** "file", "dir" or "link"; a missing source fails the step (retryable: it may appear later). */
function readSourceType(fromPath) {
  try {
    const stats = fs.lstatSync(fromPath);
    if (stats.isSymbolicLink()) {
      return "link";
    }
    return stats.isDirectory() ? "dir" : "file";
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(`[Action Runner] ${ACTION}: source not found: "${fromPath}"`, { cause: error });
    }
    throw toPathStepError(ACTION, "read", fromPath, error);
  }
}

function destinationExists(toPath) {
  try {
    fs.lstatSync(toPath);
    return true;
  } catch {
    return false;
  }
}

function describeCounts({ excluded, links }, sourceType) {
  const notes = [];
  if (links > 0 && sourceType !== "link") {
    notes.push(`copied ${links} link${links === 1 ? "" : "s"} as links`);
  }
  if (excluded > 0) {
    notes.push(`skipped ${excluded} excluded entr${excluded === 1 ? "y" : "ies"}`);
  }
  return notes.length > 0 ? ` (${notes.join(", ")})` : "";
}

async function handleCopyPath(_resources, step, logInfo, runtimeContext) {
  const fromPath = resolveStepPath(step.from, ACTION, "from");
  const toPath = resolveStepPath(step.to, ACTION, "to");
  const overwrite = step.overwrite !== false;
  const isExcluded = buildAnyNameMatcher(readExcludePatterns(step));
  const sourceType = readSourceType(fromPath);

  if (!overwrite && destinationExists(toPath)) {
    throw notRetryablePathError(ACTION, `destination already exists: "${toPath}" ("overwrite" is false)`);
  }

  const counts = { excluded: 0, links: 0 };
  // `from` itself is always copied; exclude applies to the entries below it. Links are copied
  // here as links and skipped by cpSync.
  const filter = (sourcePath, destPath) => {
    if (sourcePath !== fromPath && isExcluded(path.basename(sourcePath))) {
      counts.excluded++;
      return false;
    }
    if (fs.lstatSync(sourcePath).isSymbolicLink()) {
      if (copyLinkEntry(sourcePath, destPath, overwrite)) {
        counts.links++;
      }
      return false;
    }
    return true;
  };

  try {
    fs.mkdirSync(path.dirname(toPath), { recursive: true });
    if (sourceType === "link") {
      filter(fromPath, toPath);
    } else {
      fs.cpSync(fromPath, toPath, {
        recursive: true,
        force: overwrite,
        errorOnExist: false,
        preserveTimestamps: true,
        filter,
      });
    }
  } catch (error) {
    throw toPathStepError(ACTION, "copy to", toPath, error);
  }

  logInfo(`Copied ${sourceType} ${fromPath} to ${toPath}${describeCounts(counts, sourceType)}`);

  if (typeof step.storeAs === "string" && step.storeAs.length > 0) {
    runtimeContext[step.storeAs] = toPath;
    logInfo(`Stored destination path in context.${step.storeAs}`);
  }

  return null;
}

module.exports = {
  handleCopyPath,
};

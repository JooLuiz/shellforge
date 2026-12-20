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
 * a failure can leave a partial copy behind. On Windows, two WSL paths in the same distro are
 * copied inside WSL (wsl/wslCopyPath.js); copying between Windows and WSL is refused.
 * Not in this file: Validation (pathStepValidators.js, retryValidator.js) and name matching (nameMatcher.js).
 * Key dependencies: Node.js fs (cpSync) and path modules, nameMatcher, pathStepErrors, wslPaths, wslCopyPath.
 * See also: action-runner/handlers/listPathsHandler.js
 */

const fs = require("node:fs");
const path = require("node:path");
const { buildAnyNameMatcher, hasPathSeparator } = require("../nameMatcher");
const { resolveStepTarget, notRetryablePathError, toPathStepError } = require("./pathStepErrors");
const { copyLinkEntry } = require("./copyLinks");
const { describeLocation, displayPath } = require("../wsl/wslPaths");
const { copyPathInWsl } = require("../wsl/wslCopyPath");

const ACTION = "copyPath";
// Patterns travel one per line to the WSL copy, so control characters are refused everywhere.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f]/;

/** Patterns may come from templates, so they are checked again once resolved. */
function readExcludePatterns(step) {
  if (step.exclude === undefined) {
    return [];
  }

  const isNameList =
    Array.isArray(step.exclude) &&
    step.exclude.every(
      (pattern) =>
        typeof pattern === "string" &&
        pattern.length > 0 &&
        pattern === pattern.trim() &&
        !hasPathSeparator(pattern) &&
        !CONTROL_CHARACTERS.test(pattern)
    );

  if (!isNameList) {
    throw notRetryablePathError(
      ACTION,
      '"exclude" must be a list of file or folder names (no "/", "\\", control characters or surrounding spaces)'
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

/**
 * Both paths must be in the same place: Windows, or the same WSL distro (a distro named by one
 * "\\wsl.localhost\<distro>\..." path applies to the other). Returns the WSL distro (null = default).
 */
function resolveSharedDistro(fromTarget, toTarget) {
  const fromDistro = fromTarget.distro ?? null;
  const toDistro = toTarget.distro ?? null;
  const sameKind = fromTarget.kind === toTarget.kind;
  const distrosAgree = fromDistro === null || toDistro === null || fromDistro.toLowerCase() === toDistro.toLowerCase();

  if (!sameKind || !distrosAgree) {
    throw notRetryablePathError(
      ACTION,
      `copying between ${describeLocation(fromTarget)} and ${describeLocation(toTarget)} paths isn't supported: "${displayPath(fromTarget)}" -> "${displayPath(toTarget)}"`
    );
  }

  return fromDistro ?? toDistro;
}

async function handleCopyPath(_resources, step, logInfo, runtimeContext) {
  const fromTarget = resolveStepTarget(step, "from", ACTION);
  const toTarget = resolveStepTarget(step, "to", ACTION);
  const distro = resolveSharedDistro(fromTarget, toTarget);
  const overwrite = step.overwrite !== false;
  const excludePatterns = readExcludePatterns(step);

  if (fromTarget.kind === "wsl") {
    const fromPath = displayPath(fromTarget);
    const toPath = displayPath(toTarget);
    const sourceType = await copyPathInWsl(fromTarget, toTarget, { exclude: excludePatterns, overwrite, distro, timeoutMs: step.timeout });
    logInfo(`Copied ${sourceType} ${fromPath} to ${toPath}`);
    storeDestination(step, runtimeContext, logInfo, toPath);
    return null;
  }

  copyNativePath(fromTarget.path, toTarget.path, { excludePatterns, overwrite }, logInfo);
  storeDestination(step, runtimeContext, logInfo, toTarget.path);
  return null;
}

function storeDestination(step, runtimeContext, logInfo, toPath) {
  if (typeof step.storeAs === "string" && step.storeAs.length > 0) {
    runtimeContext[step.storeAs] = toPath;
    logInfo(`Stored destination path in context.${step.storeAs}`);
  }
}

function copyNativePath(fromPath, toPath, { excludePatterns, overwrite }, logInfo) {
  const isExcluded = buildAnyNameMatcher(excludePatterns);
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
}

module.exports = {
  handleCopyPath,
};

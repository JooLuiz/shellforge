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
 * Role: "listPaths" step: lists a folder's files and/or folders whose name matches "pattern" and
 * stores them as `{ path, name, type, relativePath }` entries (path is the absolute path).
 * On Windows a WSL path (wsl/wslPaths.js) is listed inside WSL (wsl/wslListPaths.js).
 * Not in this file: Walking and matching (listPathsWalk.js) and validation (listPathsValidator.js).
 * Key dependencies: listPathsWalk, nameMatcher, pathStepErrors, wslPaths, wslListPaths.
 * See also: action-runner/handlers/copyPathHandler.js, action-runner/handlers/deletePathHandler.js
 */

const { hasPathSeparator } = require("../nameMatcher");
const { walkFolder } = require("./listPathsWalk");
const { resolveStepTarget, notRetryablePathError, toPathStepError } = require("./pathStepErrors");
const { displayPath } = require("../wsl/wslPaths");
const { listPathsInWsl } = require("../wsl/wslListPaths");

const ACTION = "listPaths";
const DEFAULT_PATTERN = "*";
const DEFAULT_TYPE = "any";
// "." and ".." exist in every folder, so "contains" would match everything.
const DOT_NAMES = new Set([".", ".."]);
// "contains" is an exact name, not a pattern.
const WILDCARD_CHARACTERS = /[*?]/;

/** A name-only value (pattern, contains) resolved from a template is checked again here. */
function readNameOption(step, key, fallback) {
  const value = step[key];

  if (value === undefined || value === "") {
    return fallback;
  }

  if (typeof value !== "string" || hasPathSeparator(value)) {
    throw notRetryablePathError(ACTION, `"${key}" must be a file or folder name (no "/" or "\\")`);
  }

  if (key === "contains" && DOT_NAMES.has(value)) {
    throw notRetryablePathError(ACTION, '"contains" must be a real file or folder name, not "." or ".."');
  }

  if (key === "contains" && WILDCARD_CHARACTERS.test(value)) {
    throw notRetryablePathError(ACTION, '"contains" must be one exact file or folder name, without "*" or "?"');
  }

  return value;
}

function buildWalkOptions(step) {
  const recursive = step.recursive === true;

  return {
    pattern: readNameOption(step, "pattern", DEFAULT_PATTERN),
    type: typeof step.type === "string" && step.type.length > 0 ? step.type : DEFAULT_TYPE,
    contains: readNameOption(step, "contains", null),
    caseSensitive: step.caseSensitive === true,
    maxDepth: recursive ? (step.maxDepth ?? Infinity) : 1,
    // Only used inside WSL.
    timeoutMs: step.timeout,
  };
}

/** Lists a Windows folder; resolves to the entries, or null when the folder is missing. */
function listNativeFolder(rootPath, options, logInfo) {
  try {
    return walkFolder(rootPath, options, (folderPath, error) => {
      logInfo(`Skipped unreadable folder ${folderPath}: ${error.code ?? error.message}`);
    });
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

async function listFolder(target, options, logInfo) {
  if (target.kind !== "wsl") {
    return listNativeFolder(target.path, options, logInfo);
  }
  return listPathsInWsl(target, options, (message) => logInfo(`Skipped unreadable folder: ${message}`));
}

async function handleListPaths(_resources, step, logInfo, runtimeContext) {
  const target = resolveStepTarget(step, "path", ACTION);
  const rootPath = displayPath(target);
  const options = buildWalkOptions(step);
  let entries;

  try {
    entries = await listFolder(target, options, logInfo);
  } catch (error) {
    // ENOTDIR (the path is a file) is permanent and not retried.
    throw toPathStepError(ACTION, "list", rootPath, error);
  }

  if (entries === null) {
    if (step.optional !== true) {
      throw new Error(`[Action Runner] ${ACTION}: folder not found: "${rootPath}"`);
    }

    entries = [];
    logInfo(`Folder not found, storing an empty list: ${rootPath}`);
  }

  runtimeContext[step.storeAs] = entries;
  logInfo(`Found ${entries.length} path(s) matching "${options.pattern}" in ${rootPath}`);
  logInfo(`Stored path list in context.${step.storeAs}`);

  return null;
}

module.exports = {
  handleListPaths,
};

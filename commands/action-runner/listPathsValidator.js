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
 * Role: Load-time validation for the listPaths step ("pattern", "type", "recursive", "maxDepth",
 * "contains", "caseSensitive", "optional"). "type", "maxDepth" and the booleans must be literals.
 * Not in this file: Required fields (normalizeSteps.js) and walking (handlers/listPathsWalk.js).
 * Key dependencies: formatStepError, pathStepValidators helpers, nameMatcher.hasPathSeparator.
 * See also: action-runner/handlers/listPathsHandler.js
 */

const { formatStepError } = require("./stepFieldValidators");
const { hasPathSeparator } = require("./nameMatcher");
const { isTemplateText, validateBooleanFields, validatePathFields } = require("./pathStepValidators");

const LIST_PATH_TYPES = ["file", "dir", "any"];
const MAX_LIST_DEPTH = 100;
const WILDCARD_CHARACTERS = /[*?]/;
// "." and ".." exist in every folder, so they would match everything.
const DOT_NAMES = new Set([".", ".."]);

/** Returns the first problem with the step as a message, or null when it is valid. */
function findListPathsIssue(step) {
  const { pattern, type, maxDepth, contains } = step;

  if (pattern !== undefined && pattern !== "") {
    if (typeof pattern !== "string" || (!isTemplateText(pattern) && hasPathSeparator(pattern))) {
      return 'listPaths "pattern" must be a file or folder name pattern (e.g. "*.md"), without "/" or "\\"';
    }
  }

  // An empty string counts as unset (the editor clears a select to "").
  if (type !== undefined && type !== "" && !LIST_PATH_TYPES.includes(type)) {
    return `listPaths "type" must be one of: ${LIST_PATH_TYPES.join(", ")}`;
  }

  if (maxDepth !== undefined) {
    if (!Number.isInteger(maxDepth) || maxDepth < 1 || maxDepth > MAX_LIST_DEPTH) {
      return `listPaths "maxDepth" must be a whole number from 1 to ${MAX_LIST_DEPTH}`;
    }
    if (step.recursive !== true) {
      return 'listPaths "maxDepth" requires "recursive": true';
    }
  }

  return findContainsIssue(contains, type);
}

function findContainsIssue(contains, type) {
  if (contains === undefined || contains === "") {
    return null;
  }

  const isLiteral = typeof contains === "string" && !isTemplateText(contains);
  const isBadLiteral =
    isLiteral && (hasPathSeparator(contains) || WILDCARD_CHARACTERS.test(contains) || DOT_NAMES.has(contains));
  if (typeof contains !== "string" || isBadLiteral) {
    return 'listPaths "contains" must be one exact file or folder name (e.g. ".git"), without "/", "\\", "*" or "?", and not "." or ".."';
  }

  if (type === "file") {
    return 'listPaths "contains" only matches folders, so it can\'t be used with "type": "file"';
  }

  return null;
}

function validateListPathsStep(step, actionName, stepIndex) {
  validatePathFields(step, ["path"], actionName, stepIndex);
  validateBooleanFields(step, ["recursive", "caseSensitive", "optional"], actionName, stepIndex);

  const issue = findListPathsIssue(step);
  if (issue) {
    throw new Error(formatStepError(actionName, stepIndex, issue));
  }
}

module.exports = {
  LIST_PATH_TYPES,
  MAX_LIST_DEPTH,
  validateListPathsStep,
};

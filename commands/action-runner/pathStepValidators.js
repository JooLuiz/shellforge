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
 * Role: Load-time validation for writeFile ("append") and the createDir, deletePath and copyPath steps.
 * Booleans must be written as true/false (templates can't be checked at load time). Path values
 * with templates are checked again by the handlers once resolved.
 * Not in this file: Required fields (normalizeSteps.js), listPaths (listPathsValidator.js), retry rules (retryValidator.js).
 * Key dependencies: formatStepError, nameMatcher.hasPathSeparator, pathSafety.
 * See also: action-runner/handlers/deletePathHandler.js, action-runner/handlers/copyPathHandler.js
 */

const path = require("node:path");
const { formatStepError } = require("./stepFieldValidators");
const { hasPathSeparator } = require("./nameMatcher");
const { findProtectedPathIssue, isFullyQualifiedPath } = require("./pathSafety");

function isTemplateText(value) {
  return typeof value === "string" && value.includes("{{");
}

function validateBooleanFields(step, fieldNames, actionName, stepIndex) {
  fieldNames.forEach((fieldName) => {
    if (step[fieldName] !== undefined && typeof step[fieldName] !== "boolean") {
      throw new Error(formatStepError(actionName, stepIndex, `${step.action} "${fieldName}" must be a boolean`));
    }
  });
}

function validatePathFields(step, fieldNames, actionName, stepIndex) {
  fieldNames.forEach((fieldName) => {
    if (typeof step[fieldName] !== "string") {
      throw new Error(formatStepError(actionName, stepIndex, `${step.action} "${fieldName}" must be a path string`));
    }
  });
}

function validateWriteFileStep(step, actionName, stepIndex) {
  // Only "append" is checked: a non-boolean "backupIfExists" has always loaded (it counts as false).
  validateBooleanFields(step, ["append"], actionName, stepIndex);

  if (step.append === true && step.backupIfExists === true) {
    throw new Error(
      formatStepError(actionName, stepIndex, 'writeFile "append" can\'t be combined with "backupIfExists"')
    );
  }
}

function validateCreateDirStep(step, actionName, stepIndex) {
  validatePathFields(step, ["path"], actionName, stepIndex);
}

/** Returns why a template-free deletePath path is refused, or null. Shared with the editor rules. */
function findDeletePathIssue(rawPath) {
  if (isTemplateText(rawPath)) {
    return null;
  }

  if (!isFullyQualifiedPath(rawPath)) {
    return `deletePath "path" must be a full path with a drive letter or \\\\server\\share: "${rawPath}"`;
  }

  const protectedIssue = findProtectedPathIssue(path.resolve(rawPath));
  return protectedIssue ? `deletePath ${protectedIssue}: "${rawPath}"` : null;
}

function validateDeletePathStep(step, actionName, stepIndex) {
  validatePathFields(step, ["path"], actionName, stepIndex);
  validateBooleanFields(step, ["recursive", "optional"], actionName, stepIndex);

  const issue = findDeletePathIssue(step.path);
  if (issue) {
    throw new Error(formatStepError(actionName, stepIndex, issue));
  }
}

function validateExcludePatterns(step, actionName, stepIndex) {
  if (step.exclude === undefined) {
    return;
  }

  const isNameList =
    Array.isArray(step.exclude) &&
    step.exclude.every(
      (pattern) =>
        typeof pattern === "string" &&
        pattern.length > 0 &&
        pattern === pattern.trim() &&
        (isTemplateText(pattern) || !hasPathSeparator(pattern))
    );

  if (!isNameList) {
    throw new Error(
      formatStepError(
        actionName,
        stepIndex,
        'copyPath "exclude" must be a list of file or folder names or patterns (e.g. ["node_modules", "*.log"]), without "/", "\\" or surrounding spaces'
      )
    );
  }
}

function validateCopyPathStep(step, actionName, stepIndex) {
  validatePathFields(step, ["from", "to"], actionName, stepIndex);
  validateBooleanFields(step, ["overwrite"], actionName, stepIndex);
  validateExcludePatterns(step, actionName, stepIndex);
}

module.exports = {
  isTemplateText,
  validateBooleanFields,
  validatePathFields,
  validateWriteFileStep,
  validateCreateDirStep,
  validateDeletePathStep,
  validateCopyPathStep,
  findDeletePathIssue,
};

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
const { classifyPath, describeLocation, stepUsesWsl } = require("./wsl/wslPaths");
const { findWslDeletePathIssue } = require("./wsl/wslPathSafety");

// Exclude patterns travel one per line to the WSL copy.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f]/;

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

/**
 * Returns why a template-free deletePath path is refused, or null. Shared with the editor rules.
 * On Windows a WSL path gets the WSL rules and "/mnt/c/..." the Windows rules for "C:\...".
 * `step` supplies the "wsl" / "wslDistro" opt-in for "/..." paths.
 */
function findDeletePathIssue(rawPath, step = {}) {
  if (isTemplateText(rawPath)) {
    return null;
  }

  const options = { useWsl: stepUsesWsl(step) };
  const target = typeof rawPath === "string" ? classifyPath(rawPath, undefined, options) : null;
  if (target?.kind === "wsl") {
    const wslIssue = findWslDeletePathIssue(target.path);
    return wslIssue ? `deletePath ${wslIssue}: "${rawPath}"` : null;
  }

  const windowsPath = target?.fromMnt ? target.path : rawPath;
  if (!isFullyQualifiedPath(windowsPath)) {
    return `deletePath "path" must be a full path with a drive letter or \\\\server\\share, or a WSL path (/home/... with "wsl": true): "${rawPath}"`;
  }

  const protectedIssue = findProtectedPathIssue(path.resolve(windowsPath));
  return protectedIssue ? `deletePath ${protectedIssue}: "${rawPath}"` : null;
}

/** Literal copyPath paths must be in the same place (Windows, or one WSL distro). */
function findCopyLocationIssue(step) {
  if ([step.from, step.to].some(isTemplateText)) {
    return null;
  }

  const options = { useWsl: stepUsesWsl(step) };
  const fromTarget = classifyPath(step.from, undefined, options);
  const toTarget = classifyPath(step.to, undefined, options);
  const fromDistro = fromTarget.distro ?? null;
  const toDistro = toTarget.distro ?? null;
  const distrosAgree = fromDistro === null || toDistro === null || fromDistro.toLowerCase() === toDistro.toLowerCase();

  if (fromTarget.kind === toTarget.kind && distrosAgree) {
    return null;
  }
  return `copyPath can't copy between ${describeLocation(fromTarget)} and ${describeLocation(toTarget)} paths`;
}

function validateDeletePathStep(step, actionName, stepIndex) {
  validatePathFields(step, ["path"], actionName, stepIndex);
  validateBooleanFields(step, ["recursive", "optional"], actionName, stepIndex);

  const issue = findDeletePathIssue(step.path, step);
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
        !CONTROL_CHARACTERS.test(pattern) &&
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

  const locationIssue = findCopyLocationIssue(step);
  if (locationIssue) {
    throw new Error(formatStepError(actionName, stepIndex, locationIssue));
  }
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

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
 * Role: Load-time validation for the WSL step options: "wsl" (opt in to WSL for "/..." paths),
 * "wslDistro" and, on the path and file steps, "timeout" (a limit for the run inside WSL). Only steps
 * with file paths take them, and (on Windows) an opted-in step must use WSL paths. Paths with
 * templates are checked again when the step runs.
 * Not in this file: Routing paths (wsl/wslPaths.js) and the path steps' own rules (pathStepValidators.js).
 * Key dependencies: formatStepError, wslPaths.
 * See also: action-runner/wsl/wslStepTarget.js, action-runner/handlers/pathStepErrors.js
 */

const { formatStepError } = require("./stepFieldValidators");
const { findWslOptionIssue, resolveFileTarget, stepUsesWsl } = require("./wsl/wslPaths");

// The path fields each step type resolves (the WSL options apply to all of them).
const WSL_PATH_FIELDS = Object.freeze({
  listPaths: ["path"],
  copyPath: ["from", "to"],
  deletePath: ["path"],
  createDir: ["path"],
  readFile: ["path"],
  writeFile: ["path"],
  apiRequest: ["saveTo", "saveToDir"],
});

// apiRequest already has its own "timeout" (the request; a WSL save gets the same limit).
const WSL_TIMEOUT_STEPS = new Set(["listPaths", "copyPath", "deletePath", "createDir", "readFile", "writeFile"]);

function isTemplateText(value) {
  return typeof value === "string" && value.includes("{{");
}

function hasWslOption(step) {
  return step.wsl !== undefined || (step.wslDistro !== undefined && step.wslDistro !== "");
}

function findPathFieldIssue(step) {
  const literalPaths = WSL_PATH_FIELDS[step.action]
    .map((fieldName) => step[fieldName])
    .filter((value) => typeof value === "string" && value.length > 0 && !isTemplateText(value));

  for (const rawPath of literalPaths) {
    const { issue } = resolveFileTarget(rawPath, { wsl: step.wsl, wslDistro: step.wslDistro });
    if (issue) {
      return issue;
    }
  }
  return null;
}

function findWslOptionsIssue(step) {
  if (!hasWslOption(step)) {
    return null;
  }

  if (!WSL_PATH_FIELDS[step.action]) {
    return `"wsl" and "wslDistro" are only supported on ${Object.keys(WSL_PATH_FIELDS).join(", ")} steps`;
  }

  if (step.action === "apiRequest" && stepUsesWsl(step) && step.saveTo === undefined && step.saveToDir === undefined) {
    return 'apiRequest "wsl" and "wslDistro" require "saveTo" or "saveToDir"';
  }

  const optionIssue = findWslOptionIssue(step.wsl, step.wslDistro);
  // A templated distro resolves later; the handler checks the paths against it then.
  return optionIssue ?? (isTemplateText(step.wslDistro) ? null : findPathFieldIssue(step));
}

function findTimeoutIssue(step) {
  if (!WSL_TIMEOUT_STEPS.has(step.action) || step.timeout === undefined) {
    return null;
  }
  if (!Number.isInteger(step.timeout) || step.timeout < 1) {
    return `${step.action} "timeout" must be a positive whole number of milliseconds`;
  }
  return null;
}

/** Returns why the step's WSL options are wrong, or null. */
function findStepWslOptionsIssue(step) {
  return findWslOptionsIssue(step) ?? findTimeoutIssue(step);
}

function validateWslStepOptions(step, actionName, stepIndex) {
  const issue = findStepWslOptionsIssue(step);
  if (issue) {
    throw new Error(formatStepError(actionName, stepIndex, issue));
  }
}

module.exports = {
  WSL_PATH_FIELDS,
  WSL_TIMEOUT_STEPS,
  findStepWslOptionsIssue,
  validateWslStepOptions,
};

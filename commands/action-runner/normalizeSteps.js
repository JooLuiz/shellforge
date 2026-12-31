/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Validates action step configuration and normalizes legacy login format.
 * Not in this file: Runtime interpolation and handler execution.
 * Key dependencies: Shared action step contract.
 * See also: action-runner/runSteps.js, config/config-example.json
 */

const {
  formatStepError,
  validateWaitStep,
  validateWaitForPageStateStep,
  validateSetWebStorageStep,
  validateShellStep,
  validateReadFileStep,
  validateGetArgumentsStep,
  validateSecretFlag,
  validateSecretPaths,
  validateLiveOutput,
  validateSecretEnv,
} = require("./stepFieldValidators");
const {
  validateForEachStep,
  validateTryCatchStep,
  validateForEachElementStep,
  validateContinueOnError,
} = require("./controlFlowValidators");
const { validateFailStep } = require("./failStepValidator");
const { validateLogStep } = require("./logStepValidator");
const { validateIfElseStep } = require("./ifElseValidator");
const { validateWhileStep } = require("./whileValidator");
const { validateLoopControl } = require("./loopControlValidator");
const { validateTransformStep } = require("./transformStepValidator");
const { validateTemplateDefaults } = require("./templateDefaultValidator");
const { validateRetry } = require("./retryValidator");
const { validatePaginate } = require("./apiPaginateValidator");
const { validateApiRequestStep } = require("./apiRequestValidator");
const {
  validateWriteFileStep,
  validateCreateDirStep,
  validateDeletePathStep,
  validateCopyPathStep,
} = require("./pathStepValidators");
const { validateListPathsStep } = require("./listPathsValidator");
const { validateWslStepOptions } = require("./wslStepOptionsValidator");

const LEGACY_FIELDS = [
  "url",
  "usernameInput",
  "usernameValue",
  "passwordInput",
  "passwordValue",
  "loginButton",
];

const STEP_REQUIRED_FIELDS = {
  navigate: ["url"],
  type: ["selector", "value"],
  click: ["selector"],
  wait: [],
  waitForPageState: [],
  setWebStorage: [],
  closeBrowser: [],
  forEachElement: ["selector", "steps"],
  forEach: ["steps"],
  while: ["steps"],
  break: [],
  continue: [],
  apiRequest: ["url"],
  setVariable: ["source", "storeAs"],
  shell: [],
  getArguments: [],
  invokeAction: ["name"],
  tryCatch: [],
  // left/operator (or condition) are checked by ifElseValidator.js.
  ifElse: ["then"],
  writeFile: ["path", "content"],
  readFile: ["path", "storeAs"],
  listPaths: ["path", "storeAs"],
  copyPath: ["from", "to"],
  deletePath: ["path"],
  createDir: ["path"],
  transform: ["expression", "storeAs"],
  fail: [],
  log: ["message"],
};

function validateStep(step, actionName, stepIndex) {
  if (!step || typeof step !== "object") {
    throw new Error(formatStepError(actionName, stepIndex, "step must be an object"));
  }

  if (!step.action || typeof step.action !== "string") {
    throw new Error(formatStepError(actionName, stepIndex, 'missing or invalid "action"'));
  }

  const requiredFields = STEP_REQUIRED_FIELDS[step.action];

  if (!requiredFields) {
    throw new Error(
      formatStepError(
        actionName,
        stepIndex,
        `unknown action "${step.action}". Supported: navigate, type, click, wait, waitForPageState, setWebStorage, closeBrowser, forEachElement, forEach, while, break, continue, apiRequest, setVariable, shell, getArguments, invokeAction, tryCatch, ifElse, writeFile, readFile, listPaths, copyPath, deletePath, createDir, transform, fail, log`
      )
    );
  }

  for (const field of requiredFields) {
    if (step[field] === undefined || step[field] === "") {
      throw new Error(
        formatStepError(actionName, stepIndex, `missing required field "${field}" for action "${step.action}"`)
      );
    }
  }

  validateSecretFlag(step, actionName, stepIndex);
  validateTemplateDefaults(step, actionName, stepIndex);
  validateSecretPaths(step, actionName, stepIndex);
  validateLiveOutput(step, actionName, stepIndex);
  validateRetry(step, actionName, stepIndex);
  validatePaginate(step, actionName, stepIndex);
  validateWslStepOptions(step, actionName, stepIndex);

  if (step.action === "setWebStorage") {
    validateSetWebStorageStep(step, actionName, stepIndex);
  }

  if (step.action === "wait") {
    validateWaitStep(step, actionName, stepIndex);
  }

  if (step.action === "waitForPageState") {
    validateWaitForPageStateStep(step, actionName, stepIndex);
  }

  if (step.action === "forEachElement") {
    validateForEachElementStep(step, actionName, stepIndex, validateStep);
  }

  if (step.action === "apiRequest") {
    validateApiRequestStep(step, actionName, stepIndex);
  }

  if (step.action === "shell") {
    validateShellStep(step, actionName, stepIndex);
  }

  if (step.action === "readFile") {
    validateReadFileStep(step, actionName, stepIndex);
  }

  if (step.action === "writeFile") {
    validateWriteFileStep(step, actionName, stepIndex);
  }

  if (step.action === "listPaths") {
    validateListPathsStep(step, actionName, stepIndex);
  }

  if (step.action === "copyPath") {
    validateCopyPathStep(step, actionName, stepIndex);
  }

  if (step.action === "deletePath") {
    validateDeletePathStep(step, actionName, stepIndex);
  }

  if (step.action === "createDir") {
    validateCreateDirStep(step, actionName, stepIndex);
  }

  if (step.action === "transform") {
    validateTransformStep(step, actionName, stepIndex);
  }

  if (step.action === "getArguments") {
    validateGetArgumentsStep(step, actionName, stepIndex);
  }

  if (step.action === "tryCatch") {
    validateTryCatchStep(step, actionName, stepIndex, validateStep);
  }

  if (step.action === "ifElse") {
    validateIfElseStep(step, actionName, stepIndex, validateStep);
  }

  if (step.action === "forEach") {
    validateForEachStep(step, actionName, stepIndex, validateStep);
  }

  if (step.action === "while") {
    validateWhileStep(step, actionName, stepIndex, validateStep);
  }

  if (step.action === "invokeAction") {
    validateContinueOnError(step, actionName, stepIndex);
  }

  if (step.action === "fail") {
    validateFailStep(step, actionName, stepIndex);
  }

  if (step.action === "log") {
    validateLogStep(step, actionName, stepIndex);
  }
}

function validateSteps(steps, actionName) {
  if (!Array.isArray(steps) || steps.length === 0) {
    throw new Error(`[Action Runner] Action "${actionName}" must define a non-empty "steps" array`);
  }

  steps.forEach((step, index) => validateStep(step, actionName, index + 1));
  // Runs after the per-step checks, so the tree it walks is already structurally valid.
  validateLoopControl(steps, actionName);
}

function buildLegacySteps(actionConfig) {
  const missingField = LEGACY_FIELDS.find(
    (field) => actionConfig[field] === undefined || actionConfig[field] === ""
  );

  if (missingField) {
    throw new Error(`[Action Runner] Legacy action config missing field "${missingField}"`);
  }

  return [
    { action: "navigate", url: actionConfig.url },
    { action: "type", selector: actionConfig.usernameInput, value: actionConfig.usernameValue },
    { action: "type", selector: actionConfig.passwordInput, value: actionConfig.passwordValue },
    { action: "click", selector: actionConfig.loginButton },
  ];
}

function normalizeSteps(actionConfig, actionName) {
  validateSecretEnv(actionConfig, actionName);

  if (actionConfig.steps) {
    validateSteps(actionConfig.steps, actionName);
    return actionConfig.steps;
  }

  return buildLegacySteps(actionConfig);
}

module.exports = {
  normalizeSteps,
  formatStepError,
};

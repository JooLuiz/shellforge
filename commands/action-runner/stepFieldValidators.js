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
 * Role: Field-level validation for non-nesting step actions (wait, shell, apiRequest, ...).
 * Not in this file: Nested block validation (controlFlowValidators.js) and dispatch (normalizeSteps.js).
 * Key dependencies: none.
 * See also: action-runner/normalizeSteps.js
 */

const { OUTPUT_FORMATS } = require("./parseOutput");

function formatStepError(actionName, stepIndex, message) {
  return `[Action Runner] Action "${actionName}" step ${stepIndex}: ${message}`;
}

function validateWaitStep(step, actionName, stepIndex) {
  const hasMilliseconds =
    typeof step.ms === "number" && Number.isFinite(step.ms) && step.ms >= 0;

  if (!hasMilliseconds) {
    throw new Error(
      formatStepError(
        actionName,
        stepIndex,
        'wait step requires "ms" to be a non-negative number. Use "waitForPageState" for browser-state polling.'
      )
    );
  }
}

function validateWaitForPageStateStep(step, actionName, stepIndex) {
  const hasSelector = typeof step.selector === "string" && step.selector.length > 0;
  const hasUrlContains = typeof step.urlContains === "string" && step.urlContains.length > 0;
  const hasWaitForLoading = step.waitForLoading === true;

  if (!hasSelector && !hasUrlContains && !hasWaitForLoading) {
    throw new Error(
      formatStepError(
        actionName,
        stepIndex,
        'waitForPageState step requires at least one of "selector", "urlContains", or "waitForLoading": true'
      )
    );
  }
}

function validateSetWebStorageStep(step, actionName, stepIndex) {
  const hasLocalStorage = step.localStorage && typeof step.localStorage === "object";
  const hasSessionStorage = step.sessionStorage && typeof step.sessionStorage === "object";
  const hasCookies = Array.isArray(step.cookies) && step.cookies.length > 0;

  if (!hasLocalStorage && !hasSessionStorage && !hasCookies) {
    throw new Error(
      formatStepError(
        actionName,
        stepIndex,
        'setWebStorage step requires at least one of "localStorage", "sessionStorage", or "cookies"'
      )
    );
  }
}

function validateApiRequestStep(step, actionName, stepIndex) {
  if (step.auth?.type === "basic") {
    const hasUsername = typeof step.auth.username === "string" && step.auth.username.length > 0;
    const hasPassword = typeof step.auth.password === "string" && step.auth.password.length > 0;

    if (!hasUsername || !hasPassword) {
      throw new Error(
        formatStepError(
          actionName,
          stepIndex,
          'apiRequest with auth.type "basic" requires "auth.username" and "auth.password"'
        )
      );
    }
  }
}

function validateShellStep(step, actionName, stepIndex) {
  const hasCommand = typeof step.command === "string" && step.command.length > 0;
  const hasCommands = Array.isArray(step.commands) && step.commands.length > 0;

  if (!hasCommand && !hasCommands) {
    throw new Error(
      formatStepError(actionName, stepIndex, 'shell step requires "command" or "commands"')
    );
  }

  if (step.env !== undefined) {
    const isPlainObject = step.env !== null && typeof step.env === "object" && !Array.isArray(step.env);
    const hasOnlyScalarValues =
      isPlainObject &&
      Object.values(step.env).every((envValue) =>
        ["string", "number", "boolean"].includes(typeof envValue)
      );

    if (!hasOnlyScalarValues) {
      throw new Error(
        formatStepError(actionName, stepIndex, 'shell "env" must be an object of string values')
      );
    }
  }

  if (step.forwardEnvToWsl !== undefined && typeof step.forwardEnvToWsl !== "boolean") {
    throw new Error(
      formatStepError(actionName, stepIndex, 'shell "forwardEnvToWsl" must be a boolean')
    );
  }

  if (step.forwardEnvToWsl === true && Object.keys(step.env ?? {}).length === 0) {
    throw new Error(
      formatStepError(actionName, stepIndex, 'shell "forwardEnvToWsl" requires "env"')
    );
  }

  validateFormatField(step, "outputFormat", actionName, stepIndex);

  const hasOutputFormat = typeof step.outputFormat === "string" && step.outputFormat.length > 0;
  const hasStoreAs = typeof step.storeAs === "string" && step.storeAs.length > 0;

  if (hasOutputFormat && !hasStoreAs) {
    throw new Error(
      formatStepError(actionName, stepIndex, 'shell "outputFormat" requires "storeAs"')
    );
  }
}

// An empty string counts as unset (the editor clears a select to "").
function validateFormatField(step, fieldName, actionName, stepIndex) {
  const formatValue = step[fieldName];

  if (formatValue === undefined || formatValue === "") {
    return;
  }

  if (!OUTPUT_FORMATS.includes(formatValue)) {
    throw new Error(
      formatStepError(
        actionName,
        stepIndex,
        `${step.action} "${fieldName}" must be one of: ${OUTPUT_FORMATS.join(", ")}`
      )
    );
  }
}

function validateReadFileStep(step, actionName, stepIndex) {
  validateFormatField(step, "format", actionName, stepIndex);

  if (step.optional !== undefined && typeof step.optional !== "boolean") {
    throw new Error(formatStepError(actionName, stepIndex, 'readFile "optional" must be a boolean'));
  }

  if (step.encoding !== undefined && (typeof step.encoding !== "string" || !Buffer.isEncoding(step.encoding))) {
    throw new Error(
      formatStepError(actionName, stepIndex, 'readFile "encoding" must be a Node.js encoding (e.g. utf8, utf16le, latin1)')
    );
  }
}

function validateGetArgumentsStep(step, actionName, stepIndex) {
  if (step.required !== undefined && !Array.isArray(step.required)) {
    throw new Error(
      formatStepError(actionName, stepIndex, 'getArguments "required" must be an array of argument names')
    );
  }

  if (step.optional !== undefined && !Array.isArray(step.optional)) {
    throw new Error(
      formatStepError(actionName, stepIndex, 'getArguments "optional" must be an array of argument names')
    );
  }

  if (step.defaults !== undefined && (typeof step.defaults !== "object" || Array.isArray(step.defaults))) {
    throw new Error(
      formatStepError(actionName, stepIndex, 'getArguments "defaults" must be an object')
    );
  }
}

const SECRET_FLAG_ACTIONS = new Set(["shell", "apiRequest", "setVariable", "readFile", "transform"]);

function validateSecretFlag(step, actionName, stepIndex) {
  if (step.secret === undefined) {
    return;
  }

  if (typeof step.secret !== "boolean") {
    throw new Error(formatStepError(actionName, stepIndex, '"secret" must be a boolean'));
  }

  if (!SECRET_FLAG_ACTIONS.has(step.action)) {
    throw new Error(
      formatStepError(actionName, stepIndex, '"secret" is only supported on shell, apiRequest, setVariable, readFile, and transform steps')
    );
  }
}

function validateSecretPaths(step, actionName, stepIndex) {
  if (step.secretPaths === undefined) {
    return;
  }

  if (step.action !== "apiRequest") {
    throw new Error(formatStepError(actionName, stepIndex, '"secretPaths" is only supported on apiRequest steps'));
  }

  const isPathList =
    Array.isArray(step.secretPaths) &&
    step.secretPaths.every((secretPath) => typeof secretPath === "string" && secretPath.trim().length > 0);

  if (!isPathList) {
    throw new Error(formatStepError(actionName, stepIndex, '"secretPaths" must be an array of non-empty paths'));
  }

  if (step.secretPaths.length > 0 && step.secret !== true) {
    throw new Error(formatStepError(actionName, stepIndex, '"secretPaths" requires "secret": true'));
  }
}

function validateSecretEnv(actionConfig, actionName) {
  const secretEnv = actionConfig.secretEnv;

  if (secretEnv === undefined) {
    return;
  }

  const isNameList =
    Array.isArray(secretEnv) &&
    secretEnv.every((envName) => typeof envName === "string" && envName.length > 0);

  if (!isNameList) {
    throw new Error(
      `[Action Runner] Action "${actionName}": "secretEnv" must be an array of non-empty env variable names`
    );
  }
}

module.exports = {
  formatStepError,
  validateWaitStep,
  validateWaitForPageStateStep,
  validateSetWebStorageStep,
  validateApiRequestStep,
  validateShellStep,
  validateReadFileStep,
  validateGetArgumentsStep,
  validateSecretFlag,
  validateSecretPaths,
  validateSecretEnv,
};

/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Validates while steps: the ifElse-style condition, "maxIterations", "as" and "steps".
 * Not in this file: The break/continue placement rule (loopControlValidator.js) and dispatch
 * (normalizeSteps.js).
 * Key dependencies: ifElseValidator.validateCondition, controlFlowValidators.validateForEachAs;
 * nested steps go through the injected validateNestedStep callback.
 * See also: action-runner/handlers/whileHandler.js
 */

const { formatStepError } = require("./stepFieldValidators");
const { validateCondition } = require("./ifElseValidator");
const { validateForEachAs } = require("./controlFlowValidators");

function isPositiveInteger(value) {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function validateWhileStep(step, actionName, stepIndex, validateNestedStep) {
  const fail = (message) => {
    throw new Error(formatStepError(actionName, stepIndex, message));
  };

  // Every ifElseValidator message starts with the literal "ifElse", so renaming the prefix is enough.
  validateCondition(step, (message) => fail(message.replace(/^ifElse/, "while")));

  if (step.maxIterations !== undefined && !isPositiveInteger(step.maxIterations)) {
    fail('while "maxIterations" must be a positive integer');
  }

  validateForEachAs(step, actionName, stepIndex);

  if (!Array.isArray(step.steps) || step.steps.length === 0) {
    fail('while requires a non-empty "steps" array');
  }

  step.steps.forEach((subStep, subIndex) =>
    validateNestedStep(subStep, actionName, `${stepIndex}.${subIndex + 1}`)
  );
}

module.exports = {
  validateWhileStep,
};

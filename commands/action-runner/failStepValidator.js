/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Validation for the "fail" step ("message" is optional and must be a string).
 * Not in this file: Running the step (handlers/failHandler.js) and dispatch (normalizeSteps.js).
 * Key dependencies: formatStepError.
 * See also: action-runner/handlers/failHandler.js
 */

const { formatStepError } = require("./stepFieldValidators");

function validateFailStep(step, actionName, stepIndex) {
  if (step.message !== undefined && typeof step.message !== "string") {
    throw new Error(formatStepError(actionName, stepIndex, 'fail "message" must be a string'));
  }
}

module.exports = {
  validateFailStep,
};

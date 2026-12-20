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

/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Validation for the "log" step ("message" must be a non-blank string, "level" one of LOG_LEVELS).
 * "level" is a fixed value: a template there is rejected because it is not a known level.
 * Not in this file: The required-field check (normalizeSteps.js) and running the step (handlers/logHandler.js).
 * Key dependencies: formatStepError, actionLog.LOG_LEVELS.
 * See also: action-runner/handlers/logHandler.js
 */

const { formatStepError } = require("./stepFieldValidators");
const { LOG_LEVELS } = require("./actionLog");

function validateLogStep(step, actionName, stepIndex) {
  if (typeof step.message !== "string") {
    throw new Error(formatStepError(actionName, stepIndex, 'log "message" must be a string'));
  }

  if (step.message.trim().length === 0) {
    throw new Error(formatStepError(actionName, stepIndex, 'log "message" must not be blank'));
  }

  if (step.level !== undefined && !LOG_LEVELS.includes(step.level)) {
    throw new Error(
      formatStepError(actionName, stepIndex, `log "level" must be one of: ${LOG_LEVELS.join(", ")}`)
    );
  }
}

module.exports = {
  validateLogStep,
};

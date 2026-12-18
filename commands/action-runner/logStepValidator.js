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

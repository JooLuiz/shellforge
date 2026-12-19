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
 * Role: Validates the step-level "retry" option ({ times, delayMs, backoff, maxDelayMs }).
 * Values must be written as plain numbers/strings: templates can't be checked at load time.
 * Not in this file: Running the retries (stepRetry.js).
 * Key dependencies: stepRetry constants, stepFieldValidators.formatStepError.
 * See also: action-runner/stepRetry.js, ui/src/renderer/tabs/custom-actions/utils/retryStepValidation.ts
 */

const { formatStepError } = require("./stepFieldValidators");
const {
  RETRY_ACTIONS,
  RETRY_BACKOFFS,
  RETRY_KEYS,
  DEFAULT_RETRY_DELAY_MS,
  MAX_RETRY_TIMES,
  MAX_RETRY_DELAY_MS,
} = require("./stepRetry");

function isIntegerInRange(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

/** Returns the first problem with `retry` as a message, or null when it is valid. */
function findRetryIssue(step) {
  const { retry } = step;

  if (!RETRY_ACTIONS.has(step.action)) {
    return `"retry" is not supported on ${step.action} steps. Supported: ${[...RETRY_ACTIONS].join(", ")}`;
  }

  if (!retry || typeof retry !== "object" || Array.isArray(retry)) {
    return '"retry" must be an object like { "times": 2, "delayMs": 1000 }';
  }

  const unknownKey = Object.keys(retry).find((key) => !RETRY_KEYS.includes(key));
  if (unknownKey) {
    return `"retry" has unknown key "${unknownKey}". Supported: ${RETRY_KEYS.join(", ")}`;
  }

  if (!isIntegerInRange(retry.times, 1, MAX_RETRY_TIMES)) {
    return `"retry.times" must be a whole number from 1 to ${MAX_RETRY_TIMES} (retries after the first attempt)`;
  }

  if (retry.delayMs !== undefined && !isIntegerInRange(retry.delayMs, 0, MAX_RETRY_DELAY_MS)) {
    return `"retry.delayMs" must be a whole number from 0 to ${MAX_RETRY_DELAY_MS}`;
  }

  if (retry.backoff !== undefined && !RETRY_BACKOFFS.includes(retry.backoff)) {
    return `"retry.backoff" must be one of: ${RETRY_BACKOFFS.join(", ")}`;
  }

  return findMaxDelayIssue(retry) ?? findInvokeActionIssue(step) ?? findCopyPathIssue(step);
}

function findMaxDelayIssue(retry) {
  if (retry.maxDelayMs === undefined) {
    return null;
  }

  if (retry.backoff !== "linear" && retry.backoff !== "exponential") {
    return '"retry.maxDelayMs" requires "backoff": "linear" or "exponential"';
  }

  const delayMs = retry.delayMs ?? DEFAULT_RETRY_DELAY_MS;
  if (!isIntegerInRange(retry.maxDelayMs, delayMs, MAX_RETRY_DELAY_MS)) {
    return `"retry.maxDelayMs" must be a whole number from "delayMs" (${delayMs}) to ${MAX_RETRY_DELAY_MS}`;
  }

  return null;
}

function findInvokeActionIssue(step) {
  if (step.action === "invokeAction" && step.continueOnError === true) {
    return 'invokeAction can\'t use "retry" with "continueOnError": true (the failure is ignored, so it is never retried)';
  }

  return null;
}

// A folder copy is not atomic: after a partial first attempt every retry would fail on "destination exists".
function findCopyPathIssue(step) {
  if (step.action === "copyPath" && step.overwrite === false) {
    return 'copyPath can\'t use "retry" with "overwrite": false (a partial first attempt would make every retry fail)';
  }

  return null;
}

function validateRetry(step, actionName, stepIndex) {
  if (step.retry === undefined) {
    return;
  }

  const issue = findRetryIssue(step);
  if (issue) {
    throw new Error(formatStepError(actionName, stepIndex, issue));
  }
}

module.exports = {
  validateRetry,
};

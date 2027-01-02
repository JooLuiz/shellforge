/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Rejects break/continue steps that are not nested in a while/forEach of the same action.
 * Nesting through ifElse/tryCatch inside the loop is allowed; forEachElement starts a new scope
 * (its sub-steps are outside any loop for this rule).
 * Not in this file: Per-step validation (normalizeSteps.js) and runtime signals (loopSignals.js).
 * Key dependencies: stepFieldValidators.formatStepError (labels match the per-step errors).
 * See also: action-runner/normalizeSteps.js, action-runner/handlers/whileHandler.js
 */

const { formatStepError } = require("./stepFieldValidators");

const LOOP_ACTIONS = new Set(["while", "forEach"]);
const LOOP_CONTROL_ACTIONS = new Set(["break", "continue"]);
const BRANCH_KEYS = ["try", "catch", "finally", "then", "else"];

function resolveStepsScope(action, insideLoop) {
  if (LOOP_ACTIONS.has(action)) {
    return true;
  }

  return action === "forEachElement" ? false : insideLoop;
}

function walk(steps, actionName, prefix, insideLoop) {
  if (!Array.isArray(steps)) {
    return;
  }

  steps.forEach((step, index) => {
    if (!step || typeof step !== "object") {
      return;
    }

    const label = `${prefix}${index + 1}`;

    if (LOOP_CONTROL_ACTIONS.has(step.action) && !insideLoop) {
      throw new Error(
        formatStepError(
          actionName,
          label,
          `"${step.action}" must be inside a while or forEach loop of this action (directly or inside ifElse/tryCatch within the loop)`
        )
      );
    }

    walk(step.steps, actionName, `${label}.`, resolveStepsScope(step.action, insideLoop));
    BRANCH_KEYS.forEach((branchKey) => walk(step[branchKey], actionName, `${label}.${branchKey}.`, insideLoop));
  });
}

function validateLoopControl(steps, actionName) {
  walk(steps, actionName, "", false);
}

module.exports = {
  validateLoopControl,
};

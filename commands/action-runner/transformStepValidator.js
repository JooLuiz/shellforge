/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Field validation for the transform step, including a compile-only syntax check.
 * Not in this file: Running the expression (transformSandbox.js) and step dispatch (normalizeSteps.js).
 * Key dependencies: transformSandbox.compileExpression, stepFieldValidators.formatStepError.
 * See also: action-runner/handlers/transformHandler.js
 */

const { formatStepError } = require("./stepFieldValidators");
const { compileExpression, MAX_TIMEOUT_MS } = require("./transformSandbox");

// Expressions are not interpolated: a template would paste a value into source code.
const TEMPLATE_IN_EXPRESSION_REGEX = /\{\{\s*(context|env|date)\./;

function validateTransformStep(step, actionName, stepIndex) {
  if (typeof step.expression !== "string" || step.expression.trim().length === 0) {
    throw new Error(formatStepError(actionName, stepIndex, 'transform "expression" must be a non-empty string'));
  }

  if (TEMPLATE_IN_EXPRESSION_REGEX.test(step.expression)) {
    throw new Error(
      formatStepError(
        actionName,
        stepIndex,
        'transform "expression" cannot use {{...}} templates; read values directly, e.g. context.issues or new Date()'
      )
    );
  }

  if (typeof step.storeAs !== "string" || step.storeAs.trim().length === 0) {
    throw new Error(formatStepError(actionName, stepIndex, 'transform "storeAs" must be a non-empty string'));
  }

  const isValidTimeout =
    step.timeoutMs === undefined ||
    (Number.isInteger(step.timeoutMs) && step.timeoutMs >= 1 && step.timeoutMs <= MAX_TIMEOUT_MS);

  if (!isValidTimeout) {
    throw new Error(
      formatStepError(actionName, stepIndex, `transform "timeoutMs" must be an integer from 1 to ${MAX_TIMEOUT_MS}`)
    );
  }

  try {
    // Compiles only; nothing runs, so this is safe in the editor's main process.
    compileExpression(step.expression);
  } catch (error) {
    throw new Error(
      formatStepError(actionName, stepIndex, `transform "expression" has a syntax error: ${error.message}`),
      { cause: error }
    );
  }
}

module.exports = {
  validateTransformStep,
};

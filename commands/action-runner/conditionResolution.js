/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Resolves and evaluates a step condition (one leaf or an and/or/not tree) against the
 * current context. Shared by ifElse and while.
 * fileExists/dirExists on a WSL path are checked inside WSL (pathTypeCheck.js).
 * Not in this file: Operator logic (conditionEvaluator.js) and step validation (ifElseValidator.js).
 * Key dependencies: interpolateContext (condition fields arrive raw).
 * See also: action-runner/handlers/ifElseHandler.js, action-runner/handlers/whileHandler.js
 */

const { interpolateStep } = require("./interpolateContext");
const { evaluateConditionTree } = require("./conditionEvaluator");
const { evaluateConditionWithWsl } = require("./pathTypeCheck");
const { operatorNeedsRight } = require("./conditionOperators");
const { redactSecrets } = require("./secretRegistry");

const MAX_LOGGED_VALUE_LENGTH = 200;

// Masks secrets before truncating: a secret cut at the limit would no longer match the logger's mask.
function formatLoggedValue(value) {
  const rawText = typeof value === "string" ? value : JSON.stringify(value) ?? String(value);
  const text = redactSecrets(rawText);
  return text.length > MAX_LOGGED_VALUE_LENGTH ? `${text.slice(0, MAX_LOGGED_VALUE_LENGTH)}…` : text;
}

function buildRootCondition(step) {
  if (step.condition !== undefined) {
    return step.condition;
  }

  return { left: step.left, operator: step.operator, right: step.right, flags: step.flags };
}

/**
 * Resolves one leaf's templates, then evaluates it. Operators without "right" (exists, fileExists,
 * dirExists) tolerate a missing whole-field placeholder (it resolves to undefined, so the leaf is
 * false); other operators still fail. Every leaf uses the same `now`, so {{date.*}} values match
 * across leaves (one clock read per step).
 */
function createLeafEvaluator(runtimeContext, logInfo, now) {
  return async (leaf) => {
    const operator = leaf.operator;
    const resolvedLeaf = interpolateStep(
      { left: leaf.left, right: leaf.right, flags: leaf.flags },
      runtimeContext,
      { allowMissing: !operatorNeedsRight(operator), now }
    );
    const result = await evaluateConditionWithWsl(resolvedLeaf.left, operator, resolvedLeaf.right, resolvedLeaf.flags);
    const rightText = operatorNeedsRight(operator) ? ` ${formatLoggedValue(resolvedLeaf.right)}` : "";

    logInfo(`Condition "${formatLoggedValue(resolvedLeaf.left)}" ${operator}${rightText} → ${result}`);
    return result;
  };
}

/**
 * Evaluates the step's condition once, with one clock read, so a while loop sees fresh
 * {{date.*}} values on every check. Logs the combined result when the condition is a tree.
 */
async function evaluateStepCondition(step, runtimeContext, logInfo) {
  const result = await evaluateConditionTree(
    buildRootCondition(step),
    createLeafEvaluator(runtimeContext ?? {}, logInfo, new Date())
  );

  if (step.condition !== undefined) {
    logInfo(`Combined condition → ${result}`);
  }

  return result;
}

module.exports = {
  buildRootCondition,
  createLeafEvaluator,
  evaluateStepCondition,
  formatLoggedValue,
};

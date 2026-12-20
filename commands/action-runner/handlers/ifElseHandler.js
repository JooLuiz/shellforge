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
 * Role: Resolves and evaluates an ifElse condition (one leaf or an and/or/not tree) and runs then/else.
 * fileExists/dirExists on a WSL path are checked inside WSL (pathTypeCheck.js).
 * Not in this file: Operator logic (conditionEvaluator.js) and step validation (ifElseValidator.js).
 * Key dependencies: interpolateContext (condition fields arrive raw), resources.runSteps for branches.
 * See also: action-runner/conditionEvaluator.js, action-runner/runSteps.js
 */

const { interpolateStep } = require("../interpolateContext");
const { evaluateCondition, evaluateConditionTree } = require("../conditionEvaluator");
const { evaluateConditionWithWsl } = require("../pathTypeCheck");
const { operatorNeedsRight } = require("../conditionOperators");
const { redactSecrets } = require("../secretRegistry");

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

async function runBranch(resources, branchName, branchSteps, logInfo, runtimeContext) {
  if (branchSteps.length === 0) {
    return;
  }

  logInfo(`Executing ${branchName} block`);
  await resources.runSteps(resources, branchSteps, logInfo, runtimeContext);
  logInfo(`${branchName} block completed`);
}

async function handleIfElse(resources, step, logInfo, runtimeContext) {
  const thenSteps = Array.isArray(step.then) ? step.then : [];
  const elseSteps = Array.isArray(step.else) ? step.else : [];
  const isCombined = step.condition !== undefined;

  const conditionResult = await evaluateConditionTree(
    buildRootCondition(step),
    createLeafEvaluator(runtimeContext ?? {}, logInfo, new Date())
  );

  if (isCombined) {
    logInfo(`Combined condition → ${conditionResult}`);
  }

  if (conditionResult) {
    await runBranch(resources, "then", thenSteps, logInfo, runtimeContext);
  } else {
    await runBranch(resources, "else", elseSteps, logInfo, runtimeContext);
  }

  return null;
}

module.exports = {
  handleIfElse,
  evaluateCondition,
};

/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Evaluates an ifElse condition (one leaf or an and/or/not tree) and runs then/else.
 * Not in this file: Condition resolution (conditionResolution.js), operator logic
 * (conditionEvaluator.js) and step validation (ifElseValidator.js).
 * Key dependencies: conditionResolution (condition fields arrive raw), resources.runSteps for branches.
 * See also: action-runner/conditionResolution.js, action-runner/runSteps.js
 */

const { evaluateCondition } = require("../conditionEvaluator");
const { evaluateStepCondition } = require("../conditionResolution");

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
  const conditionResult = await evaluateStepCondition(step, runtimeContext, logInfo);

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

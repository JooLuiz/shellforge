/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Repeats sub-steps while an ifElse-style condition holds, re-evaluated before every
 * iteration. Exposes the 0-based iteration as context.index (or context.<as>Index); it is set
 * before each check, so the condition can read it. The previous value is restored on any exit.
 * Fails with "maxIterations (N) reached" when the condition still holds after the last allowed
 * iteration. A break/continue signal from the sub-steps leaves the loop or starts the next check.
 * Not in this file: Condition resolution (conditionResolution.js), validation (whileValidator.js).
 * Key dependencies: resources.runSteps for executing child step arrays.
 * See also: action-runner/handlers/forEachHandler.js, action-runner/loopSignals.js
 */

const { evaluateStepCondition } = require("../conditionResolution");
const { isLoopBreak, isLoopContinue } = require("../loopSignals");
const { saveContextKey, restoreContextKey } = require("./forEachHandler");

const DEFAULT_MAX_ITERATIONS = 1000;
const DEFAULT_INDEX_CONTEXT_KEY = "index";

function resolveIndexKey(step) {
  return typeof step.as === "string" && step.as.length > 0 ? `${step.as}Index` : DEFAULT_INDEX_CONTEXT_KEY;
}

async function handleWhile(resources, step, logInfo, runtimeContext) {
  const indexKey = resolveIndexKey(step);
  const maxIterations = step.maxIterations ?? DEFAULT_MAX_ITERATIONS;
  const savedIndex = saveContextKey(runtimeContext, indexKey);

  logInfo(`while starting (max ${maxIterations} iteration(s))`);

  try {
    for (let iterationIndex = 0; ; iterationIndex++) {
      runtimeContext[indexKey] = iterationIndex;

      if (!(await evaluateStepCondition(step, runtimeContext, logInfo))) {
        logInfo(`while finished after ${iterationIndex} iteration(s)`);
        return null;
      }

      if (iterationIndex >= maxIterations) {
        throw new Error(`[Action Runner] while: maxIterations (${maxIterations}) reached`);
      }

      const iterationLogInfo = (message) => logInfo(`while[${iterationIndex}] ${message}`);

      try {
        await resources.runSteps(resources, step.steps, iterationLogInfo, runtimeContext);
      } catch (error) {
        if (isLoopBreak(error)) {
          iterationLogInfo("break");
          logInfo(`while finished after ${iterationIndex + 1} iteration(s)`);
          return null;
        }
        if (!isLoopContinue(error)) {
          throw error;
        }
        iterationLogInfo("continue");
      }
    }
  } finally {
    restoreContextKey(runtimeContext, savedIndex);
  }
}

module.exports = {
  handleWhile,
  DEFAULT_MAX_ITERATIONS,
};

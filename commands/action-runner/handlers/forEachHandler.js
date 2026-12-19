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
 * Role: Iterates over a list or repeats N times, running sub-steps each iteration.
 * Exposes the current entry and index as context.item / context.index, or as context.<as> /
 * context.<as>Index when the step sets "as" (so nested loops can still read the outer entry).
 * With "continueOnError", a failed iteration is recorded and the loop goes on; the step then fails
 * with a summary of every failed iteration (optionally stored as context.<storeFailuresAs>).
 * Not in this file: DOM-driven iteration (see browserHandlers/forEachElementHandler.js), failure
 * records and summary text (forEachFailures.js).
 * Key dependencies: resources.runSteps for executing child step arrays.
 * See also: action-runner/runSteps.js, action-runner/controlFlowValidators.js
 */

const { createFailureRecord, formatFailureSummary } = require("./forEachFailures");

const DEFAULT_ITEM_CONTEXT_KEY = "item";
const DEFAULT_INDEX_CONTEXT_KEY = "index";
const NAMED_INDEX_SUFFIX = "Index";

function resolveLoopKeys(step) {
  if (typeof step.as === "string" && step.as.length > 0) {
    return { itemKey: step.as, indexKey: `${step.as}${NAMED_INDEX_SUFFIX}` };
  }

  return { itemKey: DEFAULT_ITEM_CONTEXT_KEY, indexKey: DEFAULT_INDEX_CONTEXT_KEY };
}

function saveContextKey(runtimeContext, key) {
  return { key, hadPrevious: key in runtimeContext, previousValue: runtimeContext[key] };
}

function restoreContextKey(runtimeContext, { key, hadPrevious, previousValue }) {
  if (hadPrevious) {
    runtimeContext[key] = previousValue;
    return;
  }

  delete runtimeContext[key];
}

async function handleForEach(resources, step, logInfo, runtimeContext) {
  const { itemKey, indexKey } = resolveLoopKeys(step);
  const savedItem = saveContextKey(runtimeContext, itemKey);
  const savedIndex = saveContextKey(runtimeContext, indexKey);

  const continueOnError = step.continueOnError === true;
  const failures = [];
  const failuresKey = getFailuresKey(step);

  // Stored up front (the live list) so a catch reading it still finds a list when the loop fails
  // before it starts, e.g. a "list" that is not an array. The validator keeps this key apart from
  // this loop's item/index keys, which the finally below restores.
  if (failuresKey) {
    runtimeContext[failuresKey] = failures;
  }

  const hasList = step.list !== undefined;
  if (hasList && !Array.isArray(step.list)) {
    throw new Error('[Action Runner] forEach "list" must resolve to an array');
  }

  const isListMode = hasList;
  const totalIterations = isListMode ? step.list.length : step.count;

  logInfo(
    isListMode
      ? `forEach starting over list of ${totalIterations} item(s)`
      : `forEach starting with count of ${totalIterations}`
  );

  try {
    for (let iterationIndex = 0; iterationIndex < totalIterations; iterationIndex++) {
      runtimeContext[indexKey] = iterationIndex;

      const item = isListMode ? step.list[iterationIndex] : undefined;
      if (isListMode) {
        runtimeContext[itemKey] = item;
      }

      logInfo(`forEach iteration ${iterationIndex + 1}/${totalIterations}`);

      const iterationLogInfo = (message) => logInfo(`forEach[${iterationIndex}] ${message}`);

      if (!continueOnError) {
        await resources.runSteps(resources, step.steps, iterationLogInfo, runtimeContext);
        continue;
      }

      try {
        await resources.runSteps(resources, step.steps, iterationLogInfo, runtimeContext);
      } catch (error) {
        const failure = createFailureRecord(iterationIndex, item, isListMode, error);
        failures.push(failure);
        iterationLogInfo(`failed: ${failure.error}`);
      }
    }
  } finally {
    restoreContextKey(runtimeContext, savedItem);
    restoreContextKey(runtimeContext, savedIndex);
  }

  if (continueOnError) {
    finishContinueOnError(failuresKey, logInfo, runtimeContext, failures, totalIterations);
  }

  return null;
}

/** The "storeFailuresAs" context key, or null when failures are not stored. */
function getFailuresKey(step) {
  const isStored =
    step.continueOnError === true &&
    typeof step.storeFailuresAs === "string" &&
    step.storeFailuresAs.length > 0;
  return isStored ? step.storeFailuresAs : null;
}

/** Stores the final failure list and fails the step when any iteration failed. */
function finishContinueOnError(failuresKey, logInfo, runtimeContext, failures, totalIterations) {
  // Assigned again: a nested loop reusing the same name may have replaced the list stored up front.
  if (failuresKey) {
    runtimeContext[failuresKey] = failures;
    logInfo(`Stored ${failures.length} failure(s) in context.${failuresKey}`);
  }

  if (failures.length > 0) {
    throw new Error(formatFailureSummary(failures, totalIterations));
  }
}

module.exports = {
  handleForEach,
};

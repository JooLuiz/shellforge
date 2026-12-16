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
 * Not in this file: DOM-driven iteration (see browserHandlers/forEachElementHandler.js).
 * Key dependencies: resources.runSteps for executing child step arrays.
 * See also: action-runner/runSteps.js, action-runner/controlFlowValidators.js
 */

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

      if (isListMode) {
        runtimeContext[itemKey] = step.list[iterationIndex];
      }

      logInfo(`forEach iteration ${iterationIndex + 1}/${totalIterations}`);

      await resources.runSteps(
        resources,
        step.steps,
        (message) => logInfo(`forEach[${iterationIndex}] ${message}`),
        runtimeContext
      );
    }
  } finally {
    restoreContextKey(runtimeContext, savedItem);
    restoreContextKey(runtimeContext, savedIndex);
  }

  return null;
}

module.exports = {
  handleForEach,
};

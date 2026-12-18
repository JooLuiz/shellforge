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
 * Role: Executes another action from config as a child step with isolated context.
 * Not in this file: Step handler registration and CLI argument parsing.
 * Key dependencies: resources.configs, resources.runSteps, resources.normalizeSteps.
 * See also: action-runner/action-runner.js, action-runner/runSteps.js
 */

const { enterSecretEnvScope } = require("../secretRegistry");
const { enterActionScope } = require("../actionLog");
const { markNotRetryable, isNotRetryable } = require("../stepRetry");

const MAX_INVOKE_DEPTH = 5;
const INTERNAL_CONTEXT_KEY = "__callDepth";
const FAILED_STAGE_KEY = "failedStage";

async function handleInvokeAction(resources, step, logInfo, runtimeContext) {
  const actionName = step.name;
  const actionArgs = step.args ?? {};
  const continueOnError = step.continueOnError === true;

  const currentDepth = runtimeContext[INTERNAL_CONTEXT_KEY] ?? 0;

  // Config errors below can't be fixed by retrying, so they are marked not retryable.
  if (currentDepth >= MAX_INVOKE_DEPTH) {
    throw markNotRetryable(new Error(
      `[Action Runner] invokeAction: max call depth (${MAX_INVOKE_DEPTH}) exceeded when invoking "${actionName}". Possible infinite recursion.`
    ));
  }

  const actionConfig = resources.configs?.actionRunner?.[actionName];

  if (!actionConfig) {
    throw markNotRetryable(new Error(
      `[Action Runner] invokeAction: action "${actionName}" not found in actionRunner config.`
    ));
  }

  const childSteps = normalizeChildSteps(resources, actionConfig, actionName);

  const childContext = {
    inputArgs: { ...actionArgs },
    [INTERNAL_CONTEXT_KEY]: currentDepth + 1,
  };

  logInfo(`Invoking action "${actionName}" (depth ${currentDepth + 1})`);

  const restoreSecretEnvScope = enterSecretEnvScope(actionConfig.secretEnv);
  const restoreActionScope = enterActionScope(resources, actionName);

  try {
    try {
      await resources.runSteps(resources, childSteps, (message) => {
        logInfo(`[${actionName}] ${message}`);
      }, childContext);
    } finally {
      restoreActionScope();
      restoreSecretEnvScope();
    }

    logInfo(`Action "${actionName}" completed successfully`);
  } catch (invocationError) {
    const invocationErrorMessage = invocationError?.message ?? "Unknown child action failure";
    const wrappedError = new Error(
      `[Action Runner] invokeAction "${actionName}" failed: ${invocationErrorMessage}`
    );
    runtimeContext[FAILED_STAGE_KEY] = actionName;

    if (continueOnError) {
      logInfo(`Action "${actionName}" failed but continueOnError is true: ${invocationErrorMessage}`);
    } else {
      // A config error deep in the child stays permanent; any other failure may be retried.
      throw isNotRetryable(invocationError) ? markNotRetryable(wrappedError) : wrappedError;
    }
  }

  if (typeof step.storeAs === "string" && step.storeAs.length > 0) {
    const exportedContext = { ...childContext };
    delete exportedContext[INTERNAL_CONTEXT_KEY];
    delete exportedContext.inputArgs;

    runtimeContext[step.storeAs] = exportedContext;
    logInfo(`Stored child action context in context.${step.storeAs}`);
  }

  return null;
}

function normalizeChildSteps(resources, actionConfig, actionName) {
  try {
    return resources.normalizeSteps(actionConfig, actionName);
  } catch (error) {
    throw markNotRetryable(error);
  }
}

/**
 * Retry hook (see stepRetry.buildRetryOptions): failed attempts set context.failedStage, so when a
 * later attempt succeeds it is put back to what it was before the first attempt.
 */
handleInvokeAction.prepareRetry = function prepareInvokeActionRetry(runtimeContext) {
  const hadFailedStage = FAILED_STAGE_KEY in runtimeContext;
  const previousFailedStage = runtimeContext[FAILED_STAGE_KEY];

  return {
    onRecovered() {
      if (hadFailedStage) {
        runtimeContext[FAILED_STAGE_KEY] = previousFailedStage;
      } else {
        delete runtimeContext[FAILED_STAGE_KEY];
      }
    },
  };
};

module.exports = {
  handleInvokeAction,
  INTERNAL_CONTEXT_KEY,
};

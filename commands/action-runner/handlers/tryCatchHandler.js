/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Wraps steps in try/catch/finally semantics with error context propagation.
 * Not in this file: Step execution loop and individual handler logic.
 * Key dependencies: resources.runSteps for executing child step arrays.
 * See also: action-runner/runSteps.js, action-runner/handlers/invokeActionHandler.js
 */

const { redactSecrets } = require("../secretRegistry");
const { isLoopSignal } = require("../loopSignals");

const ERROR_MESSAGE_KEY = "errorMessage";

function restoreErrorMessage(runtimeContext, hadPrevious, previousValue) {
  if (hadPrevious) {
    runtimeContext[ERROR_MESSAGE_KEY] = previousValue;
    return;
  }

  delete runtimeContext[ERROR_MESSAGE_KEY];
}

async function handleTryCatch(resources, step, logInfo, runtimeContext) {
  const trySteps = step.try ?? [];
  const catchSteps = step.catch ?? [];
  const finallySteps = step.finally ?? [];

  const hadPreviousErrorMessage = ERROR_MESSAGE_KEY in runtimeContext;
  const previousErrorMessage = runtimeContext[ERROR_MESSAGE_KEY];

  let caughtError = null;
  let pendingSignal = null;

  // A loop signal thrown from the catch or finally steps propagates through normal JS semantics.
  try {
    logInfo("Executing try block");
    await resources.runSteps(resources, trySteps, logInfo, runtimeContext);
    logInfo("try block completed successfully");
  } catch (error) {
    if (isLoopSignal(error)) {
      // break/continue is loop control, not a failure: skip catch and errorMessage, keep finally.
      pendingSignal = error;
      logInfo("try block left by loop control");
    } else {
      caughtError = error;
      // Mask secrets before the message reaches the context, where later steps could send it anywhere.
      const safeErrorMessage = redactSecrets(error.message);
      runtimeContext[ERROR_MESSAGE_KEY] = safeErrorMessage;
      logInfo(`try block failed: ${safeErrorMessage}`);

      if (catchSteps.length > 0) {
        logInfo("Executing catch block");
        await resources.runSteps(resources, catchSteps, logInfo, runtimeContext);
        logInfo("catch block completed");
      }
    }
  } finally {
    if (finallySteps.length > 0) {
      logInfo("Executing finally block");
      await resources.runSteps(resources, finallySteps, logInfo, runtimeContext);
      logInfo("finally block completed");
    }
  }

  restoreErrorMessage(runtimeContext, hadPreviousErrorMessage, previousErrorMessage);

  if (pendingSignal) {
    throw pendingSignal;
  }

  if (caughtError && catchSteps.length === 0) {
    throw caughtError;
  }

  return null;
}

module.exports = {
  handleTryCatch,
};

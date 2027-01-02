/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Internal loop-control signals thrown by the break/continue steps and caught by the
 * innermost while/forEach. They are not retryable (stepRetry.js convention), and their messages
 * read like a normal error because that is what a user sees if one ever escapes a loop.
 * Not in this file: Catching the signals (whileHandler.js, forEachHandler.js, tryCatchHandler.js).
 * See also: action-runner/handlers/breakHandler.js, action-runner/handlers/continueHandler.js
 */

class LoopBreakSignal extends Error {
  constructor() {
    super('[Action Runner] "break" step used outside a while/forEach loop');
    this.name = "LoopBreakSignal";
    this.retryable = false;
  }
}

class LoopContinueSignal extends Error {
  constructor() {
    super('[Action Runner] "continue" step used outside a while/forEach loop');
    this.name = "LoopContinueSignal";
    this.retryable = false;
  }
}

function isLoopBreak(error) {
  return error instanceof LoopBreakSignal;
}

function isLoopContinue(error) {
  return error instanceof LoopContinueSignal;
}

function isLoopSignal(error) {
  return isLoopBreak(error) || isLoopContinue(error);
}

module.exports = {
  LoopBreakSignal,
  LoopContinueSignal,
  isLoopBreak,
  isLoopContinue,
  isLoopSignal,
};

/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Ends the current iteration of the innermost while/forEach by throwing a LoopContinueSignal.
 * Not in this file: Catching the signal (whileHandler.js, forEachHandler.js) and the placement
 * rule (loopControlValidator.js).
 * See also: action-runner/loopSignals.js
 */

const { LoopContinueSignal } = require("../loopSignals");

async function handleContinue(_resources, _step, logInfo) {
  logInfo("continue: skipping to the next iteration");
  throw new LoopContinueSignal();
}

module.exports = {
  handleContinue,
};

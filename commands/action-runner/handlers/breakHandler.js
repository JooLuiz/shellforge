/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Leaves the innermost while/forEach by throwing a LoopBreakSignal.
 * Not in this file: Catching the signal (whileHandler.js, forEachHandler.js) and the placement
 * rule (loopControlValidator.js).
 * See also: action-runner/loopSignals.js
 */

const { LoopBreakSignal } = require("../loopSignals");

async function handleBreak(_resources, _step, logInfo) {
  logInfo("break: leaving the loop");
  throw new LoopBreakSignal();
}

module.exports = {
  handleBreak,
};

/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Writes a resolved value into the shared runtime context.
 * Not in this file: Resolving dynamic placeholders from source strings.
 * Key dependencies: Action runner context object.
 * See also: action-runner/interpolateContext.js, action-runner/runSteps.js
 */

const { registerSecretValue } = require("../secretRegistry");

async function handleSetVariable(_resources, step, logInfo, runtimeContext) {
  if (step.secret === true) {
    registerSecretValue(step.source);
  }

  runtimeContext[step.storeAs] = step.source;
  logInfo(`Stored value in context.${step.storeAs}`);
  return null;
}

module.exports = {
  handleSetVariable,
};

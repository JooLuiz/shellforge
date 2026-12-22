/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: "createDir" step: creates a folder and any missing parents (an existing folder is fine).
 * Not in this file: Validation (pathStepValidators.js) and error wrapping (pathStepErrors.js).
 * WSL paths (wsl/wslPaths.js) are created inside WSL (wsl/wslPathOps.js).
 * Key dependencies: Node.js fs module, pathStepErrors, wslPaths, wslPathOps.
 * See also: action-runner/handlers/deletePathHandler.js, action-runner/handlers/copyPathHandler.js
 */

const fs = require("node:fs");
const { resolveStepTarget, toPathStepError } = require("./pathStepErrors");
const { displayPath } = require("../wsl/wslPaths");
const { createDirInWsl } = require("../wsl/wslPathOps");

const ACTION = "createDir";

/** Returns true when the folder was created, false when it already existed. */
function createNativeDir(folderPath) {
  try {
    // Returns the first folder it created, or undefined when the folder already existed.
    // A file at that path fails with EEXIST, which is not retried.
    return fs.mkdirSync(folderPath, { recursive: true }) !== undefined;
  } catch (error) {
    throw toPathStepError(ACTION, "create", folderPath, error);
  }
}

async function handleCreateDir(_resources, step, logInfo, runtimeContext) {
  const target = resolveStepTarget(step, "path", ACTION);
  const folderPath = displayPath(target);
  const created = target.kind === "wsl" ? await createDirInWsl(target, { timeoutMs: step.timeout }) : createNativeDir(target.path);

  logInfo(created ? `Created folder ${folderPath}` : `Folder already exists: ${folderPath}`);

  if (typeof step.storeAs === "string" && step.storeAs.length > 0) {
    runtimeContext[step.storeAs] = folderPath;
    logInfo(`Stored folder path in context.${step.storeAs}`);
  }

  return null;
}

module.exports = {
  handleCreateDir,
};

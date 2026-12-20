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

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
 * Key dependencies: Node.js fs module, pathStepErrors.
 * See also: action-runner/handlers/deletePathHandler.js, action-runner/handlers/copyPathHandler.js
 */

const fs = require("node:fs");
const { resolveStepPath, toPathStepError } = require("./pathStepErrors");

const ACTION = "createDir";

async function handleCreateDir(_resources, step, logInfo, runtimeContext) {
  const folderPath = resolveStepPath(step.path, ACTION, "path");
  let firstCreatedPath;

  try {
    // Returns the first folder it created, or undefined when the folder already existed.
    // A file at that path fails with EEXIST, which is not retried.
    firstCreatedPath = fs.mkdirSync(folderPath, { recursive: true });
  } catch (error) {
    throw toPathStepError(ACTION, "create", folderPath, error);
  }

  logInfo(firstCreatedPath === undefined ? `Folder already exists: ${folderPath}` : `Created folder ${folderPath}`);

  if (typeof step.storeAs === "string" && step.storeAs.length > 0) {
    runtimeContext[step.storeAs] = folderPath;
    logInfo(`Stored folder path in context.${step.storeAs}`);
  }

  return null;
}

module.exports = {
  handleCreateDir,
};

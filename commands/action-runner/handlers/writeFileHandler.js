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
 * Role: Writes (or, with "append", adds) content to a file from action steps, avoiding shell command size limits.
 * Not in this file: Shell execution or API requests.
 * On Windows a WSL path (wsl/wslPaths.js) is written inside WSL (wsl/wslFileOps.js).
 * Key dependencies: Node.js fs and path modules, runtime context storage, wslStepTarget, wslFileOps.
 * See also: action-runner/runSteps.js, action-runner/handlers/shellHandler.js
 */

const fs = require("node:fs");
const path = require("node:path");
const { displayPath, formatWslPath } = require("../wsl/wslPaths");
const { writeFileInWsl } = require("../wsl/wslFileOps");
const { resolveFileStepTarget } = require("../wsl/wslStepTarget");

const ERROR_PREFIX = "[Action Runner] writeFile:";

/** `pathModule` is path (Windows) or path.posix (a path inside WSL). */
function buildBackupFilePath(filePath, pathModule = path) {
  const timestamp = new Date().toISOString().replace(/[:]/g, "-").replace("T", "-").split(".")[0];
  const extension = pathModule.extname(filePath);
  const fileNameWithoutExtension = pathModule.basename(filePath, extension);
  const parentDirectoryPath = pathModule.dirname(filePath);

  return pathModule.join(parentDirectoryPath, `${fileNameWithoutExtension}-old-${timestamp}${extension}`);
}

async function writeWslFile(target, step, content, logInfo) {
  const filePath = displayPath(target);
  const backupPath = step.backupIfExists === true ? buildBackupFilePath(target.path, path.posix) : null;
  let backedUp;

  try {
    backedUp = await writeFileInWsl(target, content, { append: step.append === true, backupPath, timeoutMs: step.timeout }, ERROR_PREFIX);
  } catch (error) {
    if (typeof error.code !== "string") {
      throw error;
    }
    throw new Error(`${ERROR_PREFIX} can't write "${filePath}": ${error.message}`, { cause: error });
  }

  if (backedUp) {
    logInfo(`Backed up existing file to ${formatWslPath(target, backupPath)}`);
  }
  logInfo(`${step.append === true ? "Appended" : "Wrote"} ${content.length} chars to ${filePath}`);
  return filePath;
}

async function handleWriteFile(_resources, step, logInfo, runtimeContext) {
  const target = resolveFileStepTarget(step, "path", ERROR_PREFIX);
  const content = typeof step.content === "object"
    ? JSON.stringify(step.content, null, 2)
    : String(step.content);

  if (target.kind === "wsl") {
    const filePath = await writeWslFile(target, step, content, logInfo);
    storeFilePath(step, runtimeContext, logInfo, filePath);
    return null;
  }

  const filePath = target.path;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });

  if (step.backupIfExists === true && fs.existsSync(filePath)) {
    const backupFilePath = buildBackupFilePath(filePath);
    fs.renameSync(filePath, backupFilePath);
    logInfo(`Backed up existing file to ${backupFilePath}`);
  }

  // append: no separator or newline is added; the validator rejects it together with backupIfExists.
  if (step.append === true) {
    fs.appendFileSync(filePath, content, "utf8");
    logInfo(`Appended ${content.length} chars to ${filePath}`);
  } else {
    fs.writeFileSync(filePath, content, "utf8");
    logInfo(`Wrote ${content.length} chars to ${filePath}`);
  }

  storeFilePath(step, runtimeContext, logInfo, filePath);
  return null;
}

function storeFilePath(step, runtimeContext, logInfo, filePath) {
  if (typeof step.storeAs === "string" && step.storeAs.length > 0) {
    runtimeContext[step.storeAs] = filePath;
    logInfo(`Stored file path in context.${step.storeAs}`);
  }
}

module.exports = {
  handleWriteFile,
};

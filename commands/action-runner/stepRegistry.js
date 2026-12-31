/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Central registry that maps step action names to executable handlers.
 * Not in this file: Step execution loop and interpolation logic.
 * Key dependencies: Browser step handlers and API/shell handlers.
 * See also: action-runner/runSteps.js, action-runner/stepHandlers.js
 */

const { browserStepHandlers } = require("./handlers/browserHandlers");
const { handleApiRequest } = require("./handlers/apiRequestHandler");
const { handleSetVariable } = require("./handlers/setVariableHandler");
const { handleShell } = require("./handlers/shellHandler");
const { handleGetArguments } = require("./handlers/getArgumentsHandler");
const { handleInvokeAction } = require("./handlers/invokeActionHandler");
const { handleTryCatch } = require("./handlers/tryCatchHandler");
const { handleIfElse } = require("./handlers/ifElseHandler");
const { handleWriteFile } = require("./handlers/writeFileHandler");
const { handleReadFile } = require("./handlers/readFileHandler");
const { handleListPaths } = require("./handlers/listPathsHandler");
const { handleCopyPath } = require("./handlers/copyPathHandler");
const { handleDeletePath } = require("./handlers/deletePathHandler");
const { handleCreateDir } = require("./handlers/createDirHandler");
const { handleForEach } = require("./handlers/forEachHandler");
const { handleWhile } = require("./handlers/whileHandler");
const { handleBreak } = require("./handlers/breakHandler");
const { handleContinue } = require("./handlers/continueHandler");
const { handleWait } = require("./handlers/waitHandler");
const { handleTransform } = require("./handlers/transformHandler");
const { handleFail } = require("./handlers/failHandler");
const { handleLog } = require("./handlers/logHandler");

const stepHandlers = {
  ...browserStepHandlers,
  apiRequest: handleApiRequest,
  setVariable: handleSetVariable,
  shell: handleShell,
  getArguments: handleGetArguments,
  invokeAction: handleInvokeAction,
  tryCatch: handleTryCatch,
  ifElse: handleIfElse,
  writeFile: handleWriteFile,
  readFile: handleReadFile,
  listPaths: handleListPaths,
  copyPath: handleCopyPath,
  deletePath: handleDeletePath,
  createDir: handleCreateDir,
  forEach: handleForEach,
  while: handleWhile,
  break: handleBreak,
  continue: handleContinue,
  wait: handleWait,
  transform: handleTransform,
  fail: handleFail,
  log: handleLog,
};

module.exports = {
  stepHandlers,
};

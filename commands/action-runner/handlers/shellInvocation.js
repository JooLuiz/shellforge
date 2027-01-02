/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

"use strict";

/**
 * Role: Builds the command and spawn options of a shell step for the current platform: the
 *   default shell (powershell.exe on Windows, /bin/bash elsewhere), the PowerShell
 *   -EncodedCommand form and the direct `[shell, ...shellArgs, "-c", command]` argv form.
 * Not in this file: Running the process (shellProcess.js) and env building (shellEnv.js).
 * Key dependencies: shellEnv.buildProcessEnv, shellFailure.DEFAULT_MAX_BUFFER.
 * See also: handlers/shellHandler.js, ui/src/shared/platform.ts (getDefaultShell, keep in sync)
 */

const path = require("node:path");
const { buildProcessEnv } = require("./shellEnv");
const { DEFAULT_MAX_BUFFER } = require("./shellFailure");

const POWERSHELL_NAMES = new Set(["powershell", "pwsh"]);

// Keep in sync with ui/src/shared/platform.ts getDefaultShell.
function defaultShellFor(platform) {
  return platform === "win32" ? "powershell.exe" : "/bin/bash";
}

// path.win32.basename splits on both "/" and "\", so it reads Windows and POSIX paths.
function isPowerShellShell(shell) {
  const name = path.win32.basename(String(shell)).toLowerCase().replace(/\.exe$/, "");
  return POWERSHELL_NAMES.has(name);
}

function buildEncodedInvocation(shellExecutable, shellArgs, resolvedCommand) {
  const encodedCommand = Buffer.from(resolvedCommand, "utf16le").toString("base64");
  return [shellExecutable, ...shellArgs, "-EncodedCommand", encodedCommand].join(" ");
}

/**
 * Returns { command, options }. Without shellArgs, `options.shell` is the shell program. With
 * shellArgs, Windows and PowerShell shells get the -EncodedCommand string with `shell: true`;
 * other shells get `options.args` (spawned directly, so the command is one argv element).
 */
function buildExecOptions(step, resolvedCommand, platform = process.platform) {
  const shellExecutable = step.shell ?? defaultShellFor(platform);
  const shellArgs = step.shellArgs ?? [];
  const baseOptions = {
    cwd: step.cwd,
    timeout: step.timeout ?? 0,
    maxBuffer: step.maxBuffer ?? DEFAULT_MAX_BUFFER,
    windowsHide: true,
  };

  const processEnv = buildProcessEnv(step);
  if (processEnv) {
    baseOptions.env = processEnv;
  }

  if (shellArgs.length === 0) {
    return {
      command: resolvedCommand,
      options: { ...baseOptions, shell: shellExecutable },
    };
  }

  if (platform === "win32" || isPowerShellShell(shellExecutable)) {
    return {
      command: buildEncodedInvocation(shellExecutable, shellArgs, resolvedCommand),
      options: { ...baseOptions, shell: true },
    };
  }

  return {
    command: shellExecutable,
    options: { ...baseOptions, args: [...shellArgs, "-c", resolvedCommand] },
  };
}

module.exports = {
  defaultShellFor,
  isPowerShellShell,
  buildExecOptions,
};

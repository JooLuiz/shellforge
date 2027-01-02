"use strict";

// Skip values for node:test ({ skip }) with a stated reason, so skipped tests say why.

const isWindows = process.platform === "win32";

const WINDOWS_ONLY = isWindows ? false : "needs Windows (PowerShell / cmd.exe)";

// The win32 platform override in the WSL tests cannot change node:path, which stays POSIX off Windows.
const WINDOWS_PATHS = isWindows ? false : "needs Windows path rules (node:path is POSIX here)";

const POSIX_ONLY = (reason) => (isWindows ? reason : false);

module.exports = { WINDOWS_ONLY, WINDOWS_PATHS, POSIX_ONLY };

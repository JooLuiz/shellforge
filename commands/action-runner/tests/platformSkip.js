"use strict";

// Skip values for node:test ({ skip }) with a stated reason, so skipped tests say why.

const isWindows = process.platform === "win32";

const WINDOWS_ONLY = isWindows ? false : "needs Windows (PowerShell / cmd.exe)";

const POSIX_ONLY = (reason) => (isWindows ? reason : false);

module.exports = { WINDOWS_ONLY, POSIX_ONLY };

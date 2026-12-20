"use strict";

/**
 * Role: Test helpers that run the real WSL scripts. On Windows they go through wsl.exe (default
 * distro); on Linux the same scripts run in the local sh, with the platform set to "win32" so
 * "/..." paths are routed the WSL way. Unsupported machines (no distro, no GNU find) skip.
 * Each test gets its own folder from `mktemp -d` under /tmp, removed afterwards.
 */

const { spawn } = require("node:child_process");
const { runWslScript, setWslLauncherForTests, BOOTSTRAP_COMMAND } = require("../wsl/wslRunner");
const { setWslPlatformForTests } = require("../wsl/wslPaths");

const USE_LOCAL_SH = process.platform === "linux";

function useLocalShell() {
  setWslPlatformForTests("win32");
  setWslLauncherForTests(({ env }) => spawn("sh", ["-c", BOOTSTRAP_COMMAND], { env, stdio: "pipe" }));
}

let availability = null;

/** Resolves to null when the scripts can run here, otherwise the reason to skip. */
async function findSkipReason() {
  if (process.platform !== "win32" && !USE_LOCAL_SH) {
    return "WSL scripts need Windows (wsl.exe) or Linux (GNU find)";
  }
  // GitHub's Windows runners have no distro; the Linux job runs these tests instead.
  if (process.platform === "win32" && process.env.CI) {
    return "no WSL distro on CI Windows runners (covered by the Linux job)";
  }
  if (USE_LOCAL_SH) {
    useLocalShell();
  }
  if (availability === null) {
    const result = await runWslScript({ script: "find --version >/dev/null && tar --version >/dev/null && realpath -m / >/dev/null" });
    availability = result.exitCode === 0 ? "" : `WSL not available: ${result.spawnError?.message ?? result.stderr.trim()}`;
  }
  return availability || null;
}

/** Runs `script` in WSL and returns its stdout as text; throws on failure. */
async function sh(script, env = {}) {
  const result = await runWslScript({ script, env });
  if (result.exitCode !== 0) {
    throw new Error(`test script failed (${result.exitCode}): ${result.stderr}`);
  }
  return result.stdout.toString("utf8");
}

/** Calls `callback(root)` with a fresh WSL folder, removed afterwards. */
async function withWslTempDir(callback) {
  const root = (await sh("mktemp -d /tmp/shellforge-test-XXXXXX")).trim();
  try {
    return await callback(root);
  } finally {
    await sh('rm -rf -- "$SFW_ROOT"', { SFW_ROOT: root });
  }
}

/** Sorted relative paths under `root` (folders end with "/", links with "@"). */
async function listTree(root) {
  const output = await sh(
    'cd "$SFW_ROOT" && find . -mindepth 1 \\( -type l -printf "%P@\\n" \\) -o \\( -type d -printf "%P/\\n" \\) -o -printf "%P\\n"',
    { SFW_ROOT: root }
  );
  return output.split("\n").filter(Boolean).sort();
}

function collectLogs() {
  const lines = [];
  return { lines, logInfo: (message) => lines.push(message) };
}

module.exports = {
  findSkipReason,
  sh,
  withWslTempDir,
  listTree,
  collectLogs,
};

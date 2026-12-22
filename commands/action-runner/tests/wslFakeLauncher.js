"use strict";

/**
 * Role: A fake wsl.exe for unit tests. installFakeWsl(respond) routes "/..." paths to WSL (platform
 * "win32") and answers every script with respond({ distro, env, script, input }), which returns
 * { exitCode, stdout, stderr } or { spawnError }. Records each call in `calls`. Call restore() after.
 */

const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");
const { setWslLauncherForTests } = require("../wsl/wslRunner");
const { setWslPlatformForTests } = require("../wsl/wslPaths");

function createFakeChild(respond, request) {
  const child = new EventEmitter();
  const inputChunks = [];
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.stdin = new PassThrough();
  // Like a real process: killing it closes it (without an exit code).
  child.kill = () => {
    child.killed = true;
    setImmediate(() => child.emit("close", null));
  };

  child.stdin.on("data", (chunk) => inputChunks.push(chunk));
  child.stdin.on("end", () => {
    // Kept on the recorded call, so tests can check what was sent on stdin.
    request.input = Buffer.concat(inputChunks);
    const answer = respond(request) ?? {};

    setImmediate(() => {
      if (answer.spawnError) {
        child.emit("error", answer.spawnError);
        return;
      }
      child.stdout.end(answer.stdout ?? "");
      child.stderr.end(answer.stderr ?? "");
      child.emit("close", answer.exitCode ?? 0);
    });
  });

  return child;
}

function installFakeWsl(respond) {
  const calls = [];
  setWslPlatformForTests("win32");
  setWslLauncherForTests((request) => {
    calls.push(request);
    return createFakeChild(respond, request);
  });

  return {
    calls,
    restore() {
      setWslPlatformForTests(null);
      setWslLauncherForTests(null);
    },
  };
}

/** Runs `callback(fake)` with a fake WSL installed, restoring the real one afterwards. */
async function withFakeWsl(respond, callback) {
  const fake = installFakeWsl(respond);
  try {
    return await callback(fake);
  } finally {
    fake.restore();
  }
}

function collectLogs() {
  const lines = [];
  return { lines, logInfo: (message) => lines.push(message) };
}

async function runHandler(handler, step) {
  const context = {};
  const { lines, logInfo } = collectLogs();
  await handler({}, step, logInfo, context);
  return { context, lines };
}

module.exports = {
  installFakeWsl,
  withFakeWsl,
  runHandler,
};

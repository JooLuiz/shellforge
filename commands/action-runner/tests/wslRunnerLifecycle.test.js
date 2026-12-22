"use strict";

// wslRunner process lifecycle: the "timeout" limit and releasing an input stream the script
// didn't read to the end (so the file it reads from can be deleted).

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");
const { runWslScript, setWslLauncherForTests } = require("../wsl/wslRunner");
const { toWslFailure, isWslSuccess, readScriptMessage } = require("../wsl/wslErrors");
const { setWslPlatformForTests } = require("../wsl/wslPaths");
const { handleCreateDir } = require("../handlers/createDirHandler");
const { isNotRetryable } = require("../stepRetry");
const { runHandler } = require("./wslFakeLauncher");

/** A child that never exits on its own (like a stuck wsl.exe); kill() closes it. */
function createStuckChild() {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.stdin = new PassThrough();
  child.kill = () => {
    child.killed = true;
    setImmediate(() => child.emit("close", null));
  };
  return child;
}

function useLauncher(t, launch) {
  setWslLauncherForTests(launch);
  setWslPlatformForTests("win32");
  t.after(() => {
    setWslLauncherForTests(null);
    setWslPlatformForTests(null);
  });
}

test("runWslScript kills wsl.exe after timeoutMs and reports a retryable timeout", async (t) => {
  let child;
  useLauncher(t, () => (child = createStuckChild()));

  const result = await runWslScript({ script: "sleep 60", timeoutMs: 20 });
  assert.equal(child.killed, true);
  assert.equal(result.timedOut, true);
  assert.equal(result.timeoutMs, 20);
  assert.equal(isWslSuccess(result), false);

  const error = toWslFailure(result, { prefix: "[Action Runner] test:", distro: "Ubuntu" });
  assert.equal(error.message, '[Action Runner] test: WSL command timed out after 20ms (WSL distro "Ubuntu")');
  assert.equal(isNotRetryable(error), false);
});

test("a step's timeout reaches wsl.exe", async (t) => {
  useLauncher(t, () => createStuckChild());
  await assert.rejects(
    runHandler(handleCreateDir, { wsl: true, path: "/srv/x", timeout: 15 }),
    (error) => /createDir: WSL command timed out after 15ms/.test(error.message) && !isNotRetryable(error)
  );
});

test("runWslScript without timeoutMs never starts a timer", async (t) => {
  useLauncher(t, () => {
    const child = createStuckChild();
    setImmediate(() => child.emit("close", 0));
    return child;
  });
  const result = await runWslScript({ script: "true", timeoutMs: 0 });
  assert.equal(result.timedOut, false);
  assert.equal(result.timeoutMs, null);
  assert.equal(isWslSuccess(result), true);
});

test("an input file the script didn't read is closed before the result, so it can be deleted", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "sf-wsl-input-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const filePath = path.join(folder, "download.bin");
  fs.writeFileSync(filePath, Buffer.alloc(4 * 1024 * 1024, 1));

  // Exits at once without reading stdin (like a script failing with EISDIR).
  useLauncher(t, () => {
    const child = createStuckChild();
    child.stdin = new PassThrough({ highWaterMark: 16 });
    setImmediate(() => {
      child.stderr.end("Is a directory\n");
      child.emit("close", 92);
    });
    return child;
  });

  const input = fs.createReadStream(filePath);
  const result = await runWslScript({ script: "S", input });
  assert.equal(input.closed, true);
  assert.equal(result.exitCode, 92);
  assert.equal(result.inputError, null, "a cut-off input after the exit is not an error");
  fs.rmSync(filePath);
  assert.equal(fs.existsSync(filePath), false);
});

test("readScriptMessage skips wsl.exe warnings printed before the script's message", () => {
  const result = { exitCode: 96, stderr: "wsl: A localhost proxy configuration was detected\r\nrefusing to delete\n\n" };
  assert.equal(readScriptMessage(result), "refusing to delete");
  assert.equal(readScriptMessage({ exitCode: 7, stderr: "  \n" }), "exit code 7");
});

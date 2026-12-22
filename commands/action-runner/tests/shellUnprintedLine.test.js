"use strict";

// shell liveOutput: a stopped command's unfinished last line, through handleShell with a fake
// child process (a real one can't be stopped at an exact point in its output).

const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");
const { handleShell } = require("../handlers/shellHandler");
const { setShellSpawnForTests } = require("../handlers/shellProcess");

const UNFINISHED_PREFIX = "shell stdout (unfinished line, not printed live): ";

function useFakeChild(t) {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.killed = false;
  child.kill = (signal) => {
    child.killed = true;
    setImmediate(() => child.emit("close", null, signal));
    return true;
  };
  setShellSpawnForTests(() => child);
  t.after(() => setShellSpawnForTests(null));
  return child;
}

function createResources() {
  const printed = [];
  return {
    printed,
    resources: { actionName: "live-action", logMessage: (_level, _name, text) => printed.push(text) },
  };
}

test("liveOutput logs a stopped command's unfinished line only through the verbose log", async (t) => {
  const child = useFakeChild(t);
  const { resources, printed } = createResources();
  const verboseLogs = [];
  const runtimeContext = {};

  const running = handleShell(
    resources,
    { command: "x", liveOutput: true, timeout: 20, ignoreExitCode: true, storeAs: "result" },
    (message) => verboseLogs.push(message),
    runtimeContext
  );
  child.stdout.write("done\npartial");
  await running;

  assert.deepStrictEqual(printed, ["shell stdout: done"]);
  assert.ok(verboseLogs.includes(`${UNFINISHED_PREFIX}partial`));
  assert.equal(runtimeContext.result.stdout, "done\npartial");
});

test("liveOutput logs the unfinished line before a stopped step fails", async (t) => {
  const child = useFakeChild(t);
  const verboseLogs = [];

  const running = handleShell(
    createResources().resources,
    { command: "x", liveOutput: true, timeout: 20 },
    (message) => verboseLogs.push(message),
    {}
  );
  child.stdout.write("partial");
  await assert.rejects(running, /timed out after 20ms/);

  assert.ok(verboseLogs.includes(`${UNFINISHED_PREFIX}partial`));
});

test("without liveOutput nothing extra is logged for a stopped command", async (t) => {
  const child = useFakeChild(t);
  const verboseLogs = [];

  const running = handleShell({}, { command: "x", timeout: 20, ignoreExitCode: true }, (message) => verboseLogs.push(message), {});
  child.stdout.write("partial");
  await running;

  assert.ok(!verboseLogs.some((message) => message.startsWith(UNFINISHED_PREFIX)));
  assert.ok(verboseLogs.includes("stdout:\npartial"));
});

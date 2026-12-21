"use strict";

// shell liveOutput with real processes (cmd.exe + Node), through handleShell.

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleShell } = require("../handlers/shellHandler");
const { createActionLogger } = require("../actionLog");
const { registerSecret, clearSecrets } = require("../secretRegistry");
const { emitterStep } = require("./fixtures/shellEmitterCommand");

function createResources() {
  const printed = [];
  const resources = {
    actionName: "live-action",
    logMessage: (level, actionName, text) => printed.push({ level, actionName, text, at: Date.now() }),
  };
  return { resources, printed };
}

test("liveOutput prints each line through the action logger before the command ends", async () => {
  const { resources, printed } = createResources();
  const verboseLogs = [];

  await handleShell(resources, emitterStep("lines", [3, 400], { liveOutput: true }), (message) => verboseLogs.push(message), {});
  const finishedAt = Date.now();

  assert.deepStrictEqual(
    printed.map(({ level, actionName, text }) => [level, actionName, text]),
    [
      ["info", "live-action", "shell stdout: line 1"],
      ["info", "live-action", "shell stdout: line 2"],
      ["info", "live-action", "shell stdout: line 3"],
    ]
  );
  assert.ok(finishedAt - printed[0].at >= 700, "the first line must print well before the command ends");
  assert.ok(verboseLogs.every((message) => !message.startsWith("stdout:")), "no stdout block at the end");
});

test("liveOutput prints each carriage-return progress update as it arrives", async () => {
  const { resources, printed } = createResources();
  const runtimeContext = {};

  await handleShell(resources, emitterStep("progress", [3, 300], { liveOutput: true, storeAs: "result" }), () => {}, runtimeContext);
  const finishedAt = Date.now();

  assert.deepStrictEqual(printed.map(({ text }) => text), ["shell stdout: 10%", "shell stdout: 20%", "shell stdout: 30%"]);
  assert.ok(finishedAt - printed[0].at >= 400, "the first update must print before the command ends");
  assert.equal(runtimeContext.result.stdout, "\r10%\r20%\r30%");
});

test("liveOutput prints stderr lines and skips the end block on an ignored failure", async () => {
  const { resources, printed } = createResources();
  const verboseLogs = [];
  const runtimeContext = {};

  await handleShell(
    resources,
    emitterStep("exit", [4, "out-line", "err-line"], { liveOutput: true, ignoreExitCode: true, storeAs: "result" }),
    (message) => verboseLogs.push(message),
    runtimeContext
  );

  assert.deepStrictEqual(printed.map(({ text }) => text).sort(), ["shell stderr: err-line", "shell stdout: out-line"]);
  assert.deepStrictEqual(runtimeContext.result, { stdout: "out-line", stderr: "err-line", exitCode: 4 });
  assert.ok(verboseLogs.every((message) => !/^std(out|err):/.test(message)));
});

test("liveOutput stores the same result as a run without it", async () => {
  const liveContext = {};
  const plainContext = {};
  const step = emitterStep("lines", [2, 0], { storeAs: "result", outputFormat: "lines" });

  await handleShell(createResources().resources, { ...step, liveOutput: true }, () => {}, liveContext);
  await handleShell({}, step, () => {}, plainContext);

  assert.deepStrictEqual(liveContext.result, plainContext.result);
  assert.deepStrictEqual(liveContext.result.parsed, ["line 1", "line 2"]);
});

test("liveOutput masks registered secrets in printed lines", async () => {
  registerSecret("live-secret-value");
  const lines = [];
  const resources = { actionName: "live-action", logMessage: () => {} };
  const realLogger = createActionLogger(false);
  resources.logMessage = (level, actionName, text) => {
    lines.push(text);
    realLogger(level, actionName, text);
  };
  const originalLog = console.log;
  const consoleLines = [];
  console.log = (message) => consoleLines.push(String(message));

  try {
    await handleShell(resources, emitterStep("out", ["token live-secret-value end"], { liveOutput: true }), () => {}, {});
  } finally {
    console.log = originalLog;
    clearSecrets();
  }

  assert.deepStrictEqual(lines, ["shell stdout: token live-secret-value end"]);
  assert.equal(consoleLines.length, 1);
  assert.match(consoleLines[0], /\[live-action\] shell stdout: token \*\*\* end/);
});

test("liveOutput falls back to logInfo when resources have no logMessage", async () => {
  const logs = [];
  await handleShell({}, emitterStep("out", ["hello"], { liveOutput: true }), (message) => logs.push(message), {});
  assert.ok(logs.includes("shell stdout: hello"));
  assert.ok(!logs.some((message) => message.startsWith("stdout:")));
});

test("liveOutput is ignored on a secret step (stdout is printed only masked, at the end)", async () => {
  const { resources, printed } = createResources();
  try {
    await handleShell(
      resources,
      emitterStep("out", ["generated-secret-token"], { liveOutput: true, secret: true, storeAs: "result" }),
      () => {},
      {}
    );
  } finally {
    clearSecrets();
  }
  assert.deepStrictEqual(printed, []);
});

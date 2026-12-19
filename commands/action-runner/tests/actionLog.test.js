"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createActionLogger, enterActionScope } = require("../actionLog");
const { registerSecret, clearSecrets } = require("../secretRegistry");

function captureConsole(run) {
  const output = { log: [], warn: [], error: [] };
  const originals = { log: console.log, warn: console.warn, error: console.error };

  for (const stream of Object.keys(output)) {
    console[stream] = (text) => output[stream].push(text);
  }

  try {
    run();
  } finally {
    Object.assign(console, originals);
  }

  return output;
}

test("each level goes to its stream with its prefix and the action name", () => {
  const logMessage = createActionLogger(true);

  const output = captureConsole(() => {
    logMessage("debug", "demo", "d");
    logMessage("info", "demo", "i");
    logMessage("warn", "demo", "w");
    logMessage("error", "demo", "e");
  });

  assert.deepEqual(output.log, ["[DEBUG] - [Action Runner] - [demo] d", "[INFO] - [Action Runner] - [demo] i"]);
  assert.deepEqual(output.warn, ["[WARN] - [Action Runner] - [demo] w"]);
  assert.deepEqual(output.error, ["[ERROR] - [Action Runner] - [demo] e"]);
});

test("debug prints only in verbose mode, the other levels always print", () => {
  const logMessage = createActionLogger(false);

  const output = captureConsole(() => {
    logMessage("debug", "demo", "hidden");
    logMessage("info", "demo", "shown");
  });

  assert.deepEqual(output.log, ["[INFO] - [Action Runner] - [demo] shown"]);
});

test("the action name part is left out when no name is set", () => {
  const logMessage = createActionLogger(false);

  const output = captureConsole(() => logMessage("info", undefined, "plain"));

  assert.deepEqual(output.log, ["[INFO] - [Action Runner] - plain"]);
});

test("registered secrets are masked", () => {
  registerSecret("super-secret-token");
  const logMessage = createActionLogger(false);

  try {
    const output = captureConsole(() => logMessage("warn", "demo", "token=super-secret-token"));
    assert.deepEqual(output.warn, ["[WARN] - [Action Runner] - [demo] token=***"]);
  } finally {
    clearSecrets();
  }
});

test("enterActionScope sets the name and restores the previous one", () => {
  const resources = { actionName: "parent" };

  const restore = enterActionScope(resources, "child");
  assert.equal(resources.actionName, "child");

  restore();
  assert.equal(resources.actionName, "parent");
});

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createActionLogger, enterActionScope } = require("../actionLog");

function captureLog(run) {
  const lines = [];
  const original = console.log;
  console.log = (text) => lines.push(text);
  try {
    run();
  } finally {
    console.log = original;
  }
  return lines;
}

test("an empty or non-string action name omits the [name] prefix", () => {
  const logMessage = createActionLogger(false);

  const lines = captureLog(() => {
    logMessage("info", "", "empty");
    logMessage("info", null, "null");
    logMessage("info", 42, "number");
  });

  assert.deepEqual(lines, [
    "[INFO] - [Action Runner] - empty",
    "[INFO] - [Action Runner] - null",
    "[INFO] - [Action Runner] - number",
  ]);
});

test("enterActionScope restores a missing parent name, so logs go back to no prefix", () => {
  const resources = {};
  const restore = enterActionScope(resources, "child");
  const logMessage = createActionLogger(false);

  const lines = captureLog(() => {
    logMessage("info", resources.actionName, "inside");
    restore();
    logMessage("info", resources.actionName, "after");
  });

  assert.deepEqual(lines, ["[INFO] - [Action Runner] - [child] inside", "[INFO] - [Action Runner] - after"]);
  assert.equal(resources.actionName, undefined);
});

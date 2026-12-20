"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { runSteps } = require("../runSteps");
const { normalizeSteps } = require("../normalizeSteps");

const noopLogInfo = () => {};

function createResources(actionName = "parent", configs = {}) {
  const calls = [];
  const resources = {
    runSteps,
    normalizeSteps,
    configs: { actionRunner: configs },
    actionName,
    logMessage: (level, name, text) => calls.push({ level, name, text }),
  };
  return { resources, calls };
}

test("log prints at info by default with the current action name", async () => {
  const { resources, calls } = createResources("lancar-horas");

  await runSteps(resources, [{ action: "log", message: "hello" }], noopLogInfo, {});

  assert.deepEqual(calls, [{ level: "info", name: "lancar-horas", text: "hello" }]);
});

test("log passes each level through", async () => {
  const { resources, calls } = createResources();
  const steps = ["debug", "info", "warn", "error"].map((level) => ({ action: "log", level, message: level }));

  await runSteps(resources, steps, noopLogInfo, {});

  assert.deepEqual(calls.map((call) => call.level), ["debug", "info", "warn", "error"]);
});

test("log interpolates the message and shows non-text placeholder values as text", async () => {
  const { resources, calls } = createResources();
  const runtimeContext = { count: 3, info: { a: 1 }, done: false, list: ["x"], ticket: "ABC-1" };
  const steps = [
    { action: "log", message: "Found {{context.count}} for {{context.ticket}}" },
    { action: "log", message: "{{context.count}}" },
    { action: "log", message: "{{context.info}}" },
    { action: "log", message: "{{context.done}}" },
    { action: "log", message: "{{context.list}}" },
  ];

  await runSteps(resources, steps, noopLogInfo, runtimeContext);

  assert.deepEqual(calls.map((call) => call.text), ["Found 3 for ABC-1", "3", '{"a":1}', "false", '["x"]']);
});

test("log falls back to logInfo when no leveled logger is set", async () => {
  const messages = [];
  const resources = { runSteps };

  await runSteps(resources, [{ action: "log", level: "warn", message: "careful" }], (message) => messages.push(message), {});

  assert.ok(messages.some((message) => message.endsWith("[warn] careful")));
});

test("log at error level does not stop later steps or change the context", async () => {
  const { resources } = createResources();
  const runtimeContext = { a: 1 };
  const steps = [
    { action: "log", level: "error", message: "bad" },
    { action: "setVariable", source: "ran", storeAs: "after" },
  ];

  await runSteps(resources, steps, noopLogInfo, runtimeContext);

  assert.deepEqual(runtimeContext, { a: 1, after: "ran" });
});

test("log inside invokeAction shows the child's name and restores the parent's after", async () => {
  const { resources, calls } = createResources("parent", {
    child: { steps: [{ action: "log", message: "in child" }] },
  });
  const steps = [
    { action: "invokeAction", name: "child" },
    { action: "log", message: "back in parent" },
  ];

  await runSteps(resources, steps, noopLogInfo, {});

  assert.deepEqual(calls.map((call) => call.name), ["child", "parent"]);
  assert.equal(resources.actionName, "parent");
});

test("the parent's action name is restored when the child fails", async () => {
  const { resources, calls } = createResources("parent", {
    child: { steps: [{ action: "fail", message: "boom" }] },
  });
  const steps = [
    { action: "invokeAction", name: "child", continueOnError: true },
    { action: "log", message: "still parent" },
  ];

  await runSteps(resources, steps, noopLogInfo, {});

  assert.equal(calls[0].name, "parent");
  assert.equal(resources.actionName, "parent");
});

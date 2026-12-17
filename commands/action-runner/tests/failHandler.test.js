"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { runSteps } = require("../runSteps");
const { handleFail, DEFAULT_FAIL_MESSAGE } = require("../handlers/failHandler");

const resources = { runSteps };
const noopLogInfo = () => {};

test("fail throws the default message when none is given", async () => {
  for (const message of [undefined, null, "", "   "]) {
    await assert.rejects(
      () => handleFail(resources, { action: "fail", message }),
      { message: `[Action Runner] fail: ${DEFAULT_FAIL_MESSAGE}` }
    );
  }
});

test("fail throws its interpolated message when run through runSteps", async () => {
  const runtimeContext = { ticket: "ABC-1" };

  await assert.rejects(
    () => runSteps(resources, [{ action: "fail", message: "{{context.ticket}} has no workspace" }], noopLogInfo, runtimeContext),
    { message: "[Action Runner] fail: ABC-1 has no workspace" }
  );
});

test("fail shows a non-text placeholder value as text instead of dropping it", async () => {
  const runtimeContext = { code: 404, info: { a: 1 }, done: false, list: ["x"] };
  const cases = [
    ["{{context.code}}", "404"],
    ["{{context.info}}", '{"a":1}'],
    ["{{context.done}}", "false"],
    ["{{context.list}}", '["x"]'],
  ];

  for (const [message, expected] of cases) {
    await assert.rejects(
      () => runSteps(resources, [{ action: "fail", message }], noopLogInfo, runtimeContext),
      { message: `[Action Runner] fail: ${expected}` }
    );
  }
});

test("fail stops the remaining steps", async () => {
  const runtimeContext = {};
  const steps = [
    { action: "fail", message: "stop" },
    { action: "setVariable", source: "ran", storeAs: "after" },
  ];

  await assert.rejects(() => runSteps(resources, steps, noopLogInfo, runtimeContext));
  assert.equal("after" in runtimeContext, false);
});

test("fail inside tryCatch exposes its message as errorMessage", async () => {
  const runtimeContext = {};
  const steps = [
    {
      action: "tryCatch",
      try: [{ action: "fail", message: "custom reason" }],
      catch: [{ action: "setVariable", source: "{{context.errorMessage}}", storeAs: "caught" }],
    },
  ];

  await runSteps(resources, steps, noopLogInfo, runtimeContext);
  assert.equal(runtimeContext.caught, "[Action Runner] fail: custom reason");
});

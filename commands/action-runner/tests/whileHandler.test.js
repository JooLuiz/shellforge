"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { runSteps } = require("../runSteps");
const { handleWhile, DEFAULT_MAX_ITERATIONS } = require("../handlers/whileHandler");

async function run(steps, runtimeContext = {}) {
  const logLines = [];
  await runSteps({ runSteps }, steps, (line) => logLines.push(line), runtimeContext);
  return logLines;
}

function marker(name) {
  return { action: "setVariable", source: name, storeAs: "lastMarker" };
}

function countMarkers(logLines) {
  return logLines.filter((line) => line.includes("Stored value in context.lastMarker")).length;
}

test("a condition false at the start runs zero iterations", async () => {
  const logLines = await run([
    { action: "while", left: "done", operator: "neq", right: "done", steps: [marker("x")] },
  ]);

  assert.equal(countMarkers(logLines), 0);
  assert.ok(logLines.some((line) => line.includes("while finished after 0 iteration(s)")));
});

test("sub-steps change the condition, which is re-evaluated before every iteration", async () => {
  const context = { status: "pending" };
  const logLines = await run(
    [
      {
        action: "while",
        left: "{{context.status}}",
        operator: "neq",
        right: "done",
        steps: [
          {
            action: "ifElse",
            left: "{{context.index}}",
            operator: "eq",
            right: "2",
            then: [{ action: "setVariable", source: "done", storeAs: "status" }],
          },
          marker("tick"),
        ],
      },
    ],
    context
  );

  assert.equal(countMarkers(logLines), 3);
  assert.equal(context.status, "done");
  assert.ok(logLines.some((line) => line.includes("while finished after 3 iteration(s)")));
});

test("the condition can read the loop index", async () => {
  const logLines = await run([
    { action: "while", left: "{{context.index}}", operator: "lt", right: "3", steps: [marker("x")] },
  ]);

  assert.equal(countMarkers(logLines), 3);
  assert.ok(logLines.some((line) => line.includes("while[0] ")));
});

test("a combined and/or/not condition works and logs the combined result", async () => {
  const logLines = await run([
    {
      action: "while",
      condition: {
        and: [
          { left: "{{context.index}}", operator: "lt", right: "2" },
          { or: [{ left: "a", operator: "eq", right: "a" }, { left: "a", operator: "eq", right: "b" }] },
          { not: { left: "x", operator: "eq", right: "y" } },
        ],
      },
      steps: [marker("x")],
    },
  ]);

  assert.equal(countMarkers(logLines), 2);
  assert.ok(logLines.some((line) => line.includes("Combined condition → false")));
});

test("the default maxIterations is 1000 and hitting it fails with the exact message", async () => {
  assert.equal(DEFAULT_MAX_ITERATIONS, 1000);
  await assert.rejects(
    () => run([{ action: "while", left: "a", operator: "eq", right: "a", steps: [marker("x")] }]),
    { message: "[Action Runner] while: maxIterations (1000) reached" }
  );
});

test("a custom maxIterations fails when the condition still holds after it", async () => {
  await assert.rejects(
    () => run([{ action: "while", left: "a", operator: "eq", right: "a", maxIterations: 2, steps: [marker("x")] }]),
    { message: "[Action Runner] while: maxIterations (2) reached" }
  );
});

test("a condition that turns false exactly at maxIterations succeeds", async () => {
  const logLines = await run([
    { action: "while", left: "{{context.index}}", operator: "lt", right: "3", maxIterations: 3, steps: [marker("x")] },
  ]);

  assert.equal(countMarkers(logLines), 3);
});

test('"as" exposes <as>Index and leaves "index" untouched', async () => {
  const context = { index: "outer" };
  const seen = [];
  const resources = {
    runSteps: async (_resources, _steps, _logInfo, runtimeContext) => {
      seen.push([runtimeContext.attemptIndex, runtimeContext.index]);
    },
  };

  await handleWhile(
    resources,
    { action: "while", left: "{{context.attemptIndex}}", operator: "lt", right: "2", as: "attempt", steps: [] },
    () => {},
    context
  );

  assert.deepEqual(seen, [[0, "outer"], [1, "outer"]]);
  assert.equal(context.index, "outer");
  assert.equal("attemptIndex" in context, false);
});

test("the previous index is restored after a normal end, a break and an error", async () => {
  const normal = { index: 7 };
  await run([{ action: "while", left: "{{context.index}}", operator: "lt", right: "1", steps: [marker("x")] }], normal);
  assert.equal(normal.index, 7);

  const broken = { index: 7 };
  await run([{ action: "while", left: "a", operator: "eq", right: "a", steps: [{ action: "break" }] }], broken);
  assert.equal(broken.index, 7);

  const failed = { index: 7 };
  await assert.rejects(
    () => run([{ action: "while", left: "a", operator: "eq", right: "a", steps: [{ action: "fail", message: "boom" }] }], failed),
    /fail: boom/
  );
  assert.equal(failed.index, 7);
});

test("the index is deleted after the loop when it had no previous value", async () => {
  const context = {};
  await run([{ action: "while", left: "{{context.index}}", operator: "lt", right: "1", steps: [marker("x")] }], context);
  assert.equal("index" in context, false);
});

test("break leaves the loop and execution continues after it", async () => {
  const context = {};
  const logLines = await run(
    [
      { action: "while", left: "a", operator: "eq", right: "a", steps: [marker("in"), { action: "break" }, marker("never")] },
      { action: "setVariable", source: "yes", storeAs: "after" },
    ],
    context
  );

  assert.equal(countMarkers(logLines), 1);
  assert.equal(context.lastMarker, "in");
  assert.equal(context.after, "yes");
  assert.ok(logLines.some((line) => line.includes("while[0] break")));
  assert.ok(logLines.some((line) => line.includes("while finished after 1 iteration(s)")));
});

test("continue skips later sub-steps and re-evaluates the condition", async () => {
  const context = {};
  const logLines = await run(
    [
      {
        action: "while",
        left: "{{context.index}}",
        operator: "lt",
        right: "3",
        steps: [marker("before"), { action: "continue" }, marker("never")],
      },
    ],
    context
  );

  assert.equal(countMarkers(logLines), 3);
  assert.equal(context.lastMarker, "before");
  assert.ok(logLines.some((line) => line.includes("while[2] continue")));
});

test("continue counts toward maxIterations", async () => {
  await assert.rejects(
    () => run([{ action: "while", left: "a", operator: "eq", right: "a", maxIterations: 2, steps: [{ action: "continue" }] }]),
    { message: "[Action Runner] while: maxIterations (2) reached" }
  );
});

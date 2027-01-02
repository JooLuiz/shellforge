"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { runSteps } = require("../runSteps");
const { isLoopSignal } = require("../loopSignals");

function createResources(extra = {}) {
  return { runSteps, ...extra };
}

async function run(steps, runtimeContext = {}, resources = createResources()) {
  const logLines = [];
  await runSteps(resources, steps, (line) => logLines.push(line), runtimeContext);
  return logLines;
}

/** Appends a value to context.trace so tests can see which sub-steps ran, in order. */
function trace(value) {
  return { action: "transform", expression: `[...(context.trace ?? []), ${JSON.stringify(value)}]`, storeAs: "trace" };
}

test("break and continue in a forEach list skip and leave the right iterations", async () => {
  const context = { item: "outer", index: 9 };
  await run(
    [
      {
        action: "forEach",
        list: ["a", "b", "c", "d"],
        steps: [
          { action: "ifElse", left: "{{context.item}}", operator: "eq", right: "b", then: [{ action: "continue" }] },
          { action: "ifElse", left: "{{context.item}}", operator: "eq", right: "d", then: [{ action: "break" }] },
          { action: "transform", expression: "[...(context.trace ?? []), context.item]", storeAs: "trace" },
        ],
      },
    ],
    context
  );

  assert.deepEqual(context.trace, ["a", "c"]);
  assert.equal(context.item, "outer");
  assert.equal(context.index, 9);
});

test("break in a forEach count leaves the loop", async () => {
  const context = {};
  const logLines = await run(
    [{ action: "forEach", count: 5, steps: [trace("tick"), { action: "break" }] }],
    context
  );

  assert.deepEqual(context.trace, ["tick"]);
  assert.ok(logLines.some((line) => line.includes("forEach[0] break")));
});

test("continue in a forEach count logs and runs every iteration", async () => {
  const context = {};
  const logLines = await run(
    [{ action: "forEach", count: 3, steps: [trace("tick"), { action: "continue" }, trace("never")] }],
    context
  );

  assert.deepEqual(context.trace, ["tick", "tick", "tick"]);
  assert.ok(logLines.some((line) => line.includes("forEach[2] continue")));
});

test("break in a forEach inside a while leaves only the forEach", async () => {
  const context = {};
  await run(
    [
      {
        action: "while",
        left: "{{context.index}}",
        operator: "lt",
        right: "2",
        steps: [
          { action: "forEach", count: 3, as: "inner", steps: [trace("inner"), { action: "break" }] },
          trace("outer"),
        ],
      },
    ],
    context
  );

  assert.deepEqual(context.trace, ["inner", "outer", "inner", "outer"]);
});

test("break in a while inside a forEach leaves only the while", async () => {
  const context = {};
  await run(
    [
      {
        action: "forEach",
        count: 2,
        steps: [
          { action: "while", left: "a", operator: "eq", right: "a", as: "w", steps: [trace("inner"), { action: "break" }] },
          trace("outer"),
        ],
      },
    ],
    context
  );

  assert.deepEqual(context.trace, ["inner", "outer", "inner", "outer"]);
});

test("break in a tryCatch try runs finally, skips catch and keeps errorMessage", async () => {
  const context = { errorMessage: "previous" };
  const logLines = await run(
    [
      {
        action: "forEach",
        count: 3,
        steps: [
          {
            action: "tryCatch",
            try: [trace("try"), { action: "break" }],
            catch: [trace("catch")],
            finally: [trace("finally")],
          },
          trace("after"),
        ],
      },
    ],
    context
  );

  assert.deepEqual(context.trace, ["try", "finally"]);
  assert.equal(context.errorMessage, "previous");
  assert.ok(logLines.some((line) => line.includes("try block left by loop control")));
});

test("break in a tryCatch try with no previous errorMessage leaves it unset", async () => {
  const context = {};
  await run(
    [{ action: "while", left: "a", operator: "eq", right: "a", steps: [{ action: "tryCatch", try: [{ action: "break" }] }] }],
    context
  );

  assert.equal("errorMessage" in context, false);
});

test("continue from a tryCatch finally block reaches the loop", async () => {
  const context = {};
  await run(
    [
      {
        action: "forEach",
        count: 2,
        steps: [{ action: "tryCatch", try: [trace("try")], finally: [{ action: "continue" }] }, trace("never")],
      },
    ],
    context
  );

  assert.deepEqual(context.trace, ["try", "try"]);
});

test("forEach continueOnError does not record break or continue as failures", async () => {
  const context = {};
  await run(
    [
      {
        action: "forEach",
        count: 4,
        continueOnError: true,
        storeFailuresAs: "failures",
        steps: [
          { action: "ifElse", left: "{{context.index}}", operator: "eq", right: "0", then: [{ action: "continue" }] },
          { action: "ifElse", left: "{{context.index}}", operator: "eq", right: "2", then: [{ action: "break" }] },
          trace("ran"),
        ],
      },
    ],
    context
  );

  assert.deepEqual(context.trace, ["ran"]);
  assert.deepEqual(context.failures, []);
});

test("forEach continueOnError still fails for a real failure recorded before a break", async () => {
  await assert.rejects(
    () =>
      run([
        {
          action: "forEach",
          count: 3,
          continueOnError: true,
          steps: [
            { action: "ifElse", left: "{{context.index}}", operator: "eq", right: "0", then: [{ action: "fail", message: "boom" }] },
            { action: "break" },
          ],
        },
      ]),
    /boom/
  );
});

function invokeResources(childSteps) {
  return createResources({
    configs: { actionRunner: { child: { steps: childSteps } } },
    // Bypasses static validation, which would reject the child's root-level break.
    normalizeSteps: (actionConfig) => actionConfig.steps,
  });
}

test("a signal escaping an invokeAction child becomes a plain, not-retryable error", async () => {
  const context = {};
  let caught;

  try {
    await run(
      [{ action: "forEach", count: 3, steps: [trace("tick"), { action: "invokeAction", name: "child" }] }],
      context,
      invokeResources([{ action: "break" }])
    );
  } catch (error) {
    caught = error;
  }

  assert.ok(caught);
  assert.equal(isLoopSignal(caught), false);
  assert.equal(caught.retryable, false);
  assert.match(caught.message, /invokeAction "child" failed: \[Action Runner\] "break" step used outside a while\/forEach loop/);
  assert.deepEqual(context.trace, ["tick"]);
  assert.equal(context.failedStage, "child");
});

test("invokeAction continueOnError goes on after a child's escaping signal", async () => {
  const context = {};
  await run(
    [
      {
        action: "forEach",
        count: 2,
        steps: [{ action: "invokeAction", name: "child", continueOnError: true }, trace("after")],
      },
    ],
    context,
    invokeResources([{ action: "continue" }])
  );

  assert.deepEqual(context.trace, ["after", "after"]);
});

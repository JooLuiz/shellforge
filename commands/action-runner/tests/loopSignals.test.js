"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  LoopBreakSignal,
  LoopContinueSignal,
  isLoopBreak,
  isLoopContinue,
  isLoopSignal,
} = require("../loopSignals");
const { runWithRetry } = require("../stepRetry");
const { handleBreak } = require("../handlers/breakHandler");
const { handleContinue } = require("../handlers/continueHandler");

test("signals are not-retryable errors with readable messages", () => {
  const breakSignal = new LoopBreakSignal();
  const continueSignal = new LoopContinueSignal();

  assert.ok(breakSignal instanceof Error);
  assert.ok(continueSignal instanceof Error);
  assert.equal(breakSignal.retryable, false);
  assert.equal(continueSignal.retryable, false);
  assert.equal(breakSignal.name, "LoopBreakSignal");
  assert.equal(continueSignal.name, "LoopContinueSignal");
  assert.equal(breakSignal.message, '[Action Runner] "break" step used outside a while/forEach loop');
  assert.equal(continueSignal.message, '[Action Runner] "continue" step used outside a while/forEach loop');
});

test("the predicates tell the signals apart from each other and from plain errors", () => {
  const breakSignal = new LoopBreakSignal();
  const continueSignal = new LoopContinueSignal();
  const plain = new Error("x");

  assert.equal(isLoopBreak(breakSignal), true);
  assert.equal(isLoopBreak(continueSignal), false);
  assert.equal(isLoopContinue(continueSignal), true);
  assert.equal(isLoopContinue(breakSignal), false);
  assert.equal(isLoopSignal(breakSignal), true);
  assert.equal(isLoopSignal(continueSignal), true);
  assert.equal(isLoopSignal(plain), false);
  assert.equal(isLoopSignal(undefined), false);
});

test("runWithRetry never retries a loop signal", async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      runWithRetry(
        async () => {
          calls++;
          throw new LoopBreakSignal();
        },
        { times: 3, delayMs: 0 },
        { sleep: async () => {} }
      ),
    LoopBreakSignal
  );
  assert.equal(calls, 1);
});

test("the break and continue handlers log and throw their signal", async () => {
  const logLines = [];
  const logInfo = (line) => logLines.push(line);

  await assert.rejects(() => handleBreak({}, { action: "break" }, logInfo), LoopBreakSignal);
  await assert.rejects(() => handleContinue({}, { action: "continue" }, logInfo), LoopContinueSignal);
  assert.deepEqual(logLines, ["break: leaving the loop", "continue: skipping to the next iteration"]);
});

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  computeRetryDelay,
  runWithRetry,
  createRetryCallbacks,
  buildRetryOptions,
  markNotRetryable,
  isNotRetryable,
  MAX_RETRY_DELAY_MS,
} = require("../stepRetry");

function createFlakyRun(failuresBeforeSuccess, result = "ok") {
  let calls = 0;
  const run = async () => {
    calls++;
    if (calls <= failuresBeforeSuccess) {
      throw new Error(`boom ${calls}`);
    }
    return result;
  };
  return { run, getCalls: () => calls };
}

function createRecordingSleep() {
  const delays = [];
  return { sleep: async (ms) => delays.push(ms), delays };
}

test("computeRetryDelay defaults to a fixed 1000ms", () => {
  assert.deepEqual([1, 2, 3].map((n) => computeRetryDelay({ times: 3 }, n)), [1000, 1000, 1000]);
});

test("computeRetryDelay grows linearly and exponentially", () => {
  const linear = { times: 4, delayMs: 100, backoff: "linear" };
  const exponential = { times: 4, delayMs: 100, backoff: "exponential" };

  assert.deepEqual([1, 2, 3, 4].map((n) => computeRetryDelay(linear, n)), [100, 200, 300, 400]);
  assert.deepEqual([1, 2, 3, 4].map((n) => computeRetryDelay(exponential, n)), [100, 200, 400, 800]);
});

test("computeRetryDelay caps at maxDelayMs and at the hard ceiling", () => {
  const capped = { times: 5, delayMs: 100, backoff: "exponential", maxDelayMs: 300 };
  assert.deepEqual([1, 2, 3, 4].map((n) => computeRetryDelay(capped, n)), [100, 200, 300, 300]);

  const huge = { times: 100, delayMs: 1000, backoff: "exponential" };
  assert.equal(computeRetryDelay(huge, 100), MAX_RETRY_DELAY_MS);
});

test("runWithRetry without retry runs once and rethrows the original error", async () => {
  const { run, getCalls } = createFlakyRun(1);

  await assert.rejects(() => runWithRetry(run, undefined), { message: "boom 1" });
  assert.equal(getCalls(), 1);
});

test("runWithRetry retries until success and reports each failed attempt", async () => {
  const { run, getCalls } = createFlakyRun(2, "done");
  const { sleep, delays } = createRecordingSleep();
  const retries = [];
  const recovered = [];

  const result = await runWithRetry(run, { times: 3, delayMs: 10, backoff: "linear" }, {
    sleep,
    onRetry: ({ attempt, totalAttempts, delayMs, error }) =>
      retries.push([attempt, totalAttempts, delayMs, error.message]),
    onRecovered: (info) => recovered.push(info),
  });

  assert.equal(result, "done");
  assert.equal(getCalls(), 3);
  assert.deepEqual(delays, [10, 20]);
  assert.deepEqual(retries, [[1, 4, 10, "boom 1"], [2, 4, 20, "boom 2"]]);
  assert.deepEqual(recovered, [{ attempt: 3, totalAttempts: 4 }]);
});

test("runWithRetry does not report recovery when the first attempt succeeds", async () => {
  const recovered = [];
  await runWithRetry(async () => "ok", { times: 2 }, { onRecovered: (info) => recovered.push(info) });
  assert.deepEqual(recovered, []);
});

test("runWithRetry rethrows the last error with the attempt count and keeps it as cause", async () => {
  const { run, getCalls } = createFlakyRun(10);
  const { sleep, delays } = createRecordingSleep();

  const error = await runWithRetry(run, { times: 2, delayMs: 5 }, { sleep }).catch((caught) => caught);

  assert.equal(getCalls(), 3);
  assert.deepEqual(delays, [5, 5]);
  assert.equal(error.message, "boom 3 (failed after 3 attempts)");
  assert.equal(error.cause.message, "boom 3");
});

test("runWithRetry rethrows a not-retryable error at once, unchanged", async () => {
  const { sleep, delays } = createRecordingSleep();
  const notRetried = [];
  const retries = [];
  const configError = markNotRetryable(new Error('action "typo" not found'));
  let calls = 0;

  const error = await runWithRetry(
    async () => {
      calls++;
      throw configError;
    },
    { times: 5, delayMs: 1000 },
    { sleep, onRetry: () => retries.push(1), onNotRetried: (info) => notRetried.push(info) }
  ).catch((caught) => caught);

  assert.equal(error, configError);
  assert.equal(error.message, 'action "typo" not found');
  assert.equal(calls, 1);
  assert.deepEqual(delays, []);
  assert.deepEqual(retries, []);
  assert.deepEqual(notRetried, [{ attempt: 1, error: configError }]);
});

test("markNotRetryable flags only real errors", () => {
  assert.equal(isNotRetryable(new Error("x")), false);
  assert.equal(isNotRetryable(markNotRetryable(new Error("x"))), true);
  assert.equal(isNotRetryable(markNotRetryable(undefined)), false);
});

test("buildRetryOptions runs the handler's recovery hook before the success log", () => {
  const order = [];
  const runtimeContext = {};
  const handler = () => {};
  handler.prepareRetry = (context) => {
    order.push(context === runtimeContext ? "prepare" : "wrong context");
    return { onRecovered: () => order.push("hook") };
  };

  const options = buildRetryOptions({
    resources: {},
    handler,
    step: { action: "invokeAction", retry: { times: 1 } },
    runtimeContext,
    stepLogInfo: (message) => order.push(message),
    label: "Step 1 (invokeAction)",
  });
  options.onRecovered({ attempt: 2, totalAttempts: 2 });

  assert.deepEqual(order, ["prepare", "hook", "succeeded on attempt 2/2"]);
});

test("buildRetryOptions skips prepareRetry for a step without retry", () => {
  const handler = () => {};
  handler.prepareRetry = () => assert.fail("prepareRetry should not run");

  assert.doesNotThrow(() =>
    buildRetryOptions({ resources: {}, handler, step: { action: "invokeAction" }, runtimeContext: {}, stepLogInfo: () => {}, label: "x" })
  );
});

test("createRetryCallbacks warns through the leveled logger with the step label", () => {
  const calls = [];
  const resources = { actionName: "sync", logMessage: (level, name, text) => calls.push({ level, name, text }) };
  const infoMessages = [];
  const callbacks = createRetryCallbacks(resources, (message) => infoMessages.push(message), "Step 2 (shell)");

  callbacks.onRetry({ attempt: 1, totalAttempts: 3, delayMs: 500, error: new Error("exit 1") });
  callbacks.onRecovered({ attempt: 2, totalAttempts: 3 });

  assert.deepEqual(calls, [
    { level: "warn", name: "sync", text: "Step 2 (shell) attempt 1/3 failed: exit 1. Retrying in 500ms" },
  ]);
  assert.deepEqual(infoMessages, ["succeeded on attempt 2/3"]);
});

test("createRetryCallbacks falls back to the step logInfo without a leveled logger", () => {
  const infoMessages = [];
  const callbacks = createRetryCallbacks({}, (message) => infoMessages.push(message), "Step 1 (click)");

  callbacks.onRetry({ attempt: 1, totalAttempts: 2, delayMs: 0, error: new Error("not found") });

  assert.deepEqual(infoMessages, ["[warn] Step 1 (click) attempt 1/2 failed: not found. Retrying in 0ms"]);
});

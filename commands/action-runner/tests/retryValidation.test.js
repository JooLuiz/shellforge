"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSteps } = require("../normalizeSteps");

function validate(steps) {
  return normalizeSteps({ steps }, "act");
}

const shellWithRetry = (retry) => ({ action: "shell", command: "echo hi", retry });

test("retry accepts valid shapes on supported actions", () => {
  const steps = [
    shellWithRetry({ times: 1 }),
    shellWithRetry({ times: 100, delayMs: 0, backoff: "fixed" }),
    shellWithRetry({ times: 3, delayMs: 500, backoff: "linear", maxDelayMs: 500 }),
    shellWithRetry({ times: 3, delayMs: 500, backoff: "exponential", maxDelayMs: 3600000 }),
    { action: "apiRequest", url: "https://example.com", retry: { times: 2 } },
    { action: "readFile", path: "a.json", storeAs: "a", retry: { times: 2 } },
    { action: "writeFile", path: "a.txt", content: "x", retry: { times: 2 } },
    { action: "invokeAction", name: "child", retry: { times: 2 } },
    { action: "invokeAction", name: "child", continueOnError: false, retry: { times: 2 } },
    { action: "navigate", url: "https://example.com", retry: { times: 2 } },
    { action: "click", selector: "#go", retry: { times: 2 } },
    { action: "type", selector: "#q", value: "x", retry: { times: 2 } },
    { action: "waitForPageState", selector: "#q", retry: { times: 2 } },
    { action: "setWebStorage", localStorage: { theme: "dark" }, retry: { times: 2 } },
  ];

  assert.doesNotThrow(() => validate(steps));
});

test("retry is rejected on unsupported actions", () => {
  const unsupported = [
    { action: "transform", expression: "1", storeAs: "x" },
    { action: "setVariable", source: "a", storeAs: "b" },
    { action: "log", message: "hi" },
    { action: "fail" },
    { action: "wait", ms: 1 },
    { action: "closeBrowser" },
    { action: "forEach", count: 1, steps: [{ action: "log", message: "x" }] },
    { action: "tryCatch", try: [{ action: "log", message: "x" }] },
    { action: "ifElse", left: "a", operator: "eq", right: "a", then: [{ action: "log", message: "x" }] },
  ];

  for (const step of unsupported) {
    assert.throws(
      () => validate([{ ...step, retry: { times: 1 } }]),
      { message: new RegExp(`"retry" is not supported on ${step.action} steps`) },
      step.action
    );
  }
});

test("retry rejects invalid values with a field-specific message", () => {
  const cases = [
    [null, /"retry" must be an object/],
    [3, /"retry" must be an object/],
    [[1], /"retry" must be an object/],
    [{ times: 2, delay: 100 }, /unknown key "delay"/],
    [{}, /"retry.times" must be a whole number from 1 to 100/],
    [{ times: 0 }, /"retry.times"/],
    [{ times: 101 }, /"retry.times"/],
    [{ times: 1.5 }, /"retry.times"/],
    [{ times: "2" }, /"retry.times"/],
    [{ times: "{{context.n}}" }, /"retry.times"/],
    [{ times: 2, delayMs: -1 }, /"retry.delayMs"/],
    [{ times: 2, delayMs: 3600001 }, /"retry.delayMs"/],
    [{ times: 2, backoff: "random" }, /"retry.backoff" must be one of: fixed, linear, exponential/],
    [{ times: 2, maxDelayMs: 5000 }, /"retry.maxDelayMs" requires "backoff"/],
    [{ times: 2, backoff: "fixed", maxDelayMs: 5000 }, /"retry.maxDelayMs" requires "backoff"/],
    [{ times: 2, backoff: "linear", maxDelayMs: 999 }, /"retry.maxDelayMs" must be a whole number from "delayMs" \(1000\)/],
    [{ times: 2, delayMs: 10, backoff: "linear", maxDelayMs: 3600001 }, /"retry.maxDelayMs"/],
  ];

  for (const [retry, expected] of cases) {
    assert.throws(() => validate([shellWithRetry(retry)]), { message: expected }, JSON.stringify(retry));
  }
});

test("retry error names the action and step", () => {
  assert.throws(
    () => validate([{ action: "log", message: "a" }, shellWithRetry({ times: 0 })]),
    { message: /^\[Action Runner\] Action "act" step 2: "retry.times"/ }
  );
});

test("retry is rejected on invokeAction with continueOnError: true", () => {
  assert.throws(
    () => validate([{ action: "invokeAction", name: "child", continueOnError: true, retry: { times: 2 } }]),
    { message: /can't use "retry" with "continueOnError": true/ }
  );
});

test("retry is validated on nested steps, including forEachElement sub-steps", () => {
  assert.throws(
    () => validate([{ action: "forEach", count: 2, steps: [shellWithRetry({ times: 0 })] }]),
    { message: /"retry.times"/ }
  );
  assert.throws(
    () => validate([{ action: "forEachElement", selector: ".row", steps: [{ action: "log", message: "x", retry: { times: 1 } }] }]),
    { message: /"retry" is not supported on log steps/ }
  );
  assert.doesNotThrow(() =>
    validate([{ action: "forEachElement", selector: ".row", steps: [{ action: "click", selector: "a", retry: { times: 1 } }] }])
  );
});

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSteps } = require("../normalizeSteps");
const { runSteps } = require("../runSteps");

function validate(steps) {
  return normalizeSteps({ steps }, "date-test");
}

test("an unknown date key is reported at validation with the step and field", () => {
  assert.throws(
    () => validate([{ action: "log", message: "ok" }, { action: "log", message: "at {{date.week}}" }]),
    (error) =>
      error.message ===
      '[Action Runner] Action "date-test" step 2: "message": unknown date value in "{{date.week}}": use now, localNow, today, time or timestamp'
  );
});

test("a ?? default on a date template is reported at validation with the date message", () => {
  for (const message of ["{{date.today ?? 'x'}}", "{{date.today ?? nope}}", "{{date.now ?? '{'}}"]) {
    assert.throws(() => validate([{ action: "log", message }]), /date values always exist; remove the \?\? default/, message);
  }
});

test("invalid date templates are found in nested steps and ifElse condition trees", () => {
  const nested = [{ action: "log", message: "{{date.yesterday}}" }];

  assert.throws(() => validate([{ action: "forEach", count: 1, steps: nested }]), /unknown date value/);
  assert.throws(
    () =>
      validate([
        {
          action: "ifElse",
          condition: { and: [{ left: "{{context.a}}", operator: "exists" }, { left: "{{date.week}}", operator: "eq", right: "1" }] },
          then: [],
        },
      ]),
    /"condition": unknown date value/
  );
});

test("valid date templates pass validation", () => {
  assert.doesNotThrow(() =>
    validate([
      { action: "log", message: "{{date.localNow}} {{date.now}} {{date.today}} {{date.time}} {{date.timestamp}}" },
      { action: "ifElse", left: "{{date.today}}", operator: "eq", right: "2026-12-25", then: [] },
    ])
  );
});

test("a transform expression cannot use date templates", () => {
  assert.throws(
    () => validate([{ action: "transform", expression: "'{{date.now}}'", storeAs: "x" }]),
    /cannot use \{\{\.\.\.\}\} templates; read values directly, e\.g\. context\.issues or new Date\(\)/
  );
});

test("ifElse leaves share one date even when time passes between them", async (testContext) => {
  testContext.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const logLines = [];
  const logInfo = (line) => {
    logLines.push(line);
    testContext.mock.timers.tick(5000);
  };
  const step = {
    action: "ifElse",
    condition: {
      and: [
        { left: "{{date.timestamp}}", operator: "neq", right: "0" },
        { left: "{{date.timestamp}}", operator: "neq", right: "0" },
      ],
    },
    then: [],
  };

  await runSteps({ runSteps }, [step], logInfo, {});

  const loggedValues = logLines.filter((line) => line.includes("Condition \"")).map((line) => line.match(/"(\d+)"/)[1]);
  assert.equal(loggedValues.length, 2);
  assert.equal(loggedValues[0], loggedValues[1]);
});

test("a retried step reuses the date resolved before the first attempt", async (testContext) => {
  testContext.mock.timers.enable({ apis: ["Date"], now: 2_000_000 });
  const requestedUrls = [];
  testContext.mock.method(globalThis, "fetch", async (url) => {
    requestedUrls.push(String(url));
    testContext.mock.timers.tick(60_000);
    if (requestedUrls.length < 3) {
      throw new Error("network down");
    }
    return {
      ok: true,
      status: 200,
      statusText: "OK",
      headers: { get: () => "application/json", forEach: () => {} },
      json: async () => ({}),
      text: async () => "{}",
    };
  });
  const resources = { runSteps, actionName: "date-test", logMessage: () => {} };
  const step = {
    action: "apiRequest",
    url: "https://api.example.com/items?at={{date.timestamp}}",
    retry: { times: 2, delayMs: 0 },
  };

  await runSteps(resources, [step], () => {}, {});

  assert.equal(requestedUrls.length, 3);
  assert.deepEqual(new Set(requestedUrls), new Set(["https://api.example.com/items?at=2000000"]));
});

test("each step reads the clock again", async (testContext) => {
  testContext.mock.timers.enable({ apis: ["Date"], now: 3_000_000 });
  const runtimeContext = {};
  const steps = [
    { action: "setVariable", storeAs: "first", source: "{{date.timestamp}}" },
    { action: "setVariable", storeAs: "second", source: "{{date.timestamp}}" },
  ];

  await runSteps({ runSteps }, steps, () => testContext.mock.timers.tick(1000), runtimeContext);

  assert.equal(typeof runtimeContext.first, "number");
  assert.ok(runtimeContext.second > runtimeContext.first);
});

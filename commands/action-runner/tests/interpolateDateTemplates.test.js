"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { interpolateStep } = require("../interpolateContext");

const FIXED_DATE = new Date(Date.UTC(2026, 11, 20, 14, 3, 5, 123));

test("date templates resolve from options.now", () => {
  const step = interpolateStep(
    { message: "at {{date.now}}", stamp: "{{date.timestamp}}", day: "{{ date.today }}" },
    {},
    { now: FIXED_DATE }
  );

  assert.equal(step.message, "at 2026-12-20T14:03:05.123Z");
  assert.equal(step.stamp, FIXED_DATE.getTime());
  assert.match(step.day, /^\d{4}-\d{2}-\d{2}$/);
});

test("timestamp is a number as a whole field and text inside a string", () => {
  const step = interpolateStep({ whole: "{{date.timestamp}}", text: "id-{{date.timestamp}}" }, {}, { now: FIXED_DATE });

  assert.equal(step.whole, 1797775385123);
  assert.equal(step.text, "id-1797775385123");
});

test("every date template in one step uses the same instant", () => {
  const step = interpolateStep(
    { now: "{{date.now}}", local: "{{date.localNow}}", stamp: "{{date.timestamp}}", nested: ["{{date.timestamp}}"] },
    {}
  );

  assert.equal(new Date(step.now).getTime(), step.stamp);
  assert.equal(new Date(step.local).getTime(), step.stamp);
  assert.equal(step.nested[0], step.stamp);
});

test("date templates mix with context and env templates", () => {
  process.env.SF_DATE_TEST_NAME = "runner";
  try {
    const step = interpolateStep(
      { line: "{{date.now}} {{context.stage}} {{env.SF_DATE_TEST_NAME}}" },
      { stage: "planned" },
      { now: FIXED_DATE }
    );
    assert.equal(step.line, "2026-12-20T14:03:05.123Z planned runner");
  } finally {
    delete process.env.SF_DATE_TEST_NAME;
  }
});

test("a context value named date is unaffected", () => {
  const step = interpolateStep({ value: "{{context.date.today}}" }, { date: { today: "stored" } });
  assert.equal(step.value, "stored");
});

test("an unknown date key or a ?? default fails at run time", () => {
  assert.throws(() => interpolateStep({ value: "{{date.week}}" }, {}), /unknown date value in "\{\{date.week\}\}"/);
  assert.throws(() => interpolateStep({ value: "x {{date.now ?? 'n'}}" }, {}), /date values always exist/);
});

test("allowMissing does not change date templates", () => {
  const step = interpolateStep({ left: "{{date.timestamp}}" }, {}, { allowMissing: true, now: FIXED_DATE });
  assert.equal(step.left, FIXED_DATE.getTime());
});

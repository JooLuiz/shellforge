"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  DATE_TEMPLATE_KEYS,
  formatUtcOffset,
  resolveDateTemplate,
  findInvalidDateTemplate,
} = require("../dateTemplate");

const FIXED_DATE = new Date(Date.UTC(2026, 0, 5, 7, 8, 9, 45));

function pad(value, length = 2) {
  return String(value).padStart(length, "0");
}

function expectedLocalDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function expectedLocalTime(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

const resolve = (key) => resolveDateTemplate(`{{date.${key}}}`, key, FIXED_DATE);

test("the date scope has exactly the documented keys", () => {
  assert.deepEqual(DATE_TEMPLATE_KEYS, ["now", "localNow", "today", "time", "timestamp"]);
});

test("now is the UTC ISO string and timestamp the epoch milliseconds", () => {
  assert.equal(resolve("now"), "2026-01-05T07:08:09.045Z");
  assert.equal(resolve("timestamp"), FIXED_DATE.getTime());
});

test("today and time use the local time zone with zero padding", () => {
  assert.equal(resolve("today"), expectedLocalDate(FIXED_DATE));
  assert.equal(resolve("time"), expectedLocalTime(FIXED_DATE));
  assert.match(resolve("today"), /^\d{4}-\d{2}-\d{2}$/);
  assert.match(resolve("time"), /^\d{2}:\d{2}:\d{2}$/);
});

test("localNow is the local date and time with milliseconds and the UTC offset", () => {
  const offset = formatUtcOffset(-FIXED_DATE.getTimezoneOffset());
  const expected = `${expectedLocalDate(FIXED_DATE)}T${expectedLocalTime(FIXED_DATE)}.045${offset}`;

  assert.equal(resolve("localNow"), expected);
  assert.equal(new Date(resolve("localNow")).getTime(), FIXED_DATE.getTime());
});

test("formatUtcOffset handles UTC, negative and half-hour offsets", () => {
  assert.equal(formatUtcOffset(0), "+00:00");
  assert.equal(formatUtcOffset(-180), "-03:00");
  assert.equal(formatUtcOffset(330), "+05:30");
  assert.equal(formatUtcOffset(-570), "-09:30");
  assert.equal(formatUtcOffset(825), "+13:45");
});

test("an unknown key or a nested path fails with the list of keys", () => {
  for (const key of ["foo", "Now", "now.x", "", "toString", "__proto__"]) {
    assert.throws(
      () => resolveDateTemplate(`{{date.${key}}}`, key, FIXED_DATE),
      /\[Action Runner\] unknown date value in "\{\{date\..*\}\}": use now, localNow, today, time or timestamp/,
      key
    );
  }
});

test("a ?? default on a date template fails", () => {
  assert.throws(
    () => resolveDateTemplate("{{date.today ?? 'x'}}", "today ?? 'x'", FIXED_DATE),
    /\[Action Runner\] "\{\{date.today \?\? 'x'\}\}": date values always exist; remove the \?\? default/
  );
});

test("findInvalidDateTemplate searches strings, arrays and objects deeply", () => {
  assert.equal(findInvalidDateTemplate("at {{date.now}} on {{ date.today }}"), null);
  assert.equal(findInvalidDateTemplate({ a: [1, true, null, { b: "{{date.timestamp}}" }] }), null);
  assert.equal(findInvalidDateTemplate("{{context.date.foo}} {{env.date}}"), null);

  assert.match(findInvalidDateTemplate("x {{date.week}}"), /unknown date value in "\{\{date.week\}\}"/);
  assert.match(findInvalidDateTemplate({ a: [{ b: "{{date.now ?? ''}}" }] }), /date values always exist/);
});

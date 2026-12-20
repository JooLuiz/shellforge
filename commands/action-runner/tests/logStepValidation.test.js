"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSteps } = require("../normalizeSteps");

function validate(step) {
  return normalizeSteps({ steps: [step] }, "demo");
}

test("log accepts a message with or without a level", () => {
  assert.doesNotThrow(() => validate({ action: "log", message: "hi" }));
  for (const level of ["debug", "info", "warn", "error"]) {
    assert.doesNotThrow(() => validate({ action: "log", level, message: "{{context.x}}" }));
  }
});

test("log requires a message", () => {
  for (const message of [undefined, ""]) {
    assert.throws(() => validate({ action: "log", message }), /missing required field "message"/);
  }
});

test("log rejects a message that is not a string", () => {
  for (const message of [5, true, null, { a: 1 }, ["x"]]) {
    assert.throws(() => validate({ action: "log", message }), /log "message" must be a string/);
  }
});

test("log rejects a message of only spaces", () => {
  for (const message of ["   ", "\t\n"]) {
    assert.throws(() => validate({ action: "log", message }), /log "message" must not be blank/);
  }
});

test("log is allowed inside forEachElement and still validated there", () => {
  const forEachElement = (subStep) => ({ action: "forEachElement", selector: ".row", steps: [subStep] });

  assert.doesNotThrow(() => validate(forEachElement({ action: "log", message: "row" })));
  assert.throws(
    () => validate(forEachElement({ action: "log", level: "trace", message: "row" })),
    /log "level" must be one of/
  );
});

test("log rejects an unknown or templated level", () => {
  for (const level of ["trace", "INFO", "", "{{context.level}}", 1]) {
    assert.throws(
      () => validate({ action: "log", level, message: "hi" }),
      /log "level" must be one of: debug, info, warn, error/
    );
  }
});

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSteps } = require("../normalizeSteps");

function normalizeReadFileStep(stepOverrides) {
  return normalizeSteps(
    { steps: [{ action: "readFile", path: "C:\\data\\in.json", storeAs: "data", ...stepOverrides }] },
    "readfile-validation"
  );
}

test("normalizeSteps accepts a readFile step with every option", () => {
  assert.doesNotThrow(() =>
    normalizeReadFileStep({ format: "json", encoding: "utf8", optional: true, secret: true })
  );
});

test("normalizeSteps accepts readFile with an empty format (editor cleared the select)", () => {
  assert.doesNotThrow(() => normalizeReadFileStep({ format: "" }));
});

test("normalizeSteps requires readFile path and storeAs", () => {
  assert.throws(() => normalizeReadFileStep({ path: undefined }), /missing required field "path"/);
  assert.throws(() => normalizeReadFileStep({ storeAs: "" }), /missing required field "storeAs"/);
});

test("normalizeSteps rejects an unknown readFile format", () => {
  assert.throws(
    () => normalizeReadFileStep({ format: "yaml" }),
    /readFile "format" must be one of: text, json, lines/
  );
});

test("normalizeSteps rejects a non-boolean readFile optional", () => {
  assert.throws(() => normalizeReadFileStep({ optional: "yes" }), /readFile "optional" must be a boolean/);
});

test("normalizeSteps rejects an empty or unknown readFile encoding", () => {
  for (const encoding of ["", "utf-16", 8]) {
    assert.throws(
      () => normalizeReadFileStep({ encoding }),
      /readFile "encoding" must be a Node.js encoding/
    );
  }
});

test("normalizeSteps accepts Node.js readFile encodings", () => {
  for (const encoding of ["utf8", "utf16le", "latin1", "ascii"]) {
    assert.doesNotThrow(() => normalizeReadFileStep({ encoding }));
  }
});

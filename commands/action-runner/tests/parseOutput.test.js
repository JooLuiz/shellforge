"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { parseOutput, stripBom, OUTPUT_FORMATS } = require("../parseOutput");

test("parseOutput supports text, json and lines", () => {
  assert.deepEqual(OUTPUT_FORMATS, ["text", "json", "lines"]);
});

test("parseOutput text returns the input unchanged", () => {
  assert.equal(parseOutput("  a\r\nb  ", "text", "test"), "  a\r\nb  ");
});

test("parseOutput json parses objects and arrays and ignores surrounding whitespace", () => {
  assert.deepEqual(parseOutput('\r\n{"a":[1,2]}\r\n', "json", "test"), { a: [1, 2] });
  assert.deepEqual(parseOutput("[1, 2, 3]", "json", "test"), [1, 2, 3]);
});

test("parseOutput json strips a UTF-8 BOM", () => {
  assert.deepEqual(parseOutput('﻿{"ok":true}', "json", "test"), { ok: true });
});

test("parseOutput json error names the label and never includes the content", () => {
  assert.throws(
    () => parseOutput("not-json super-secret-value", "json", "shell"),
    (error) => {
      assert.match(error.message, /shell: output is not valid JSON/);
      assert.doesNotMatch(error.message, /super-secret-value/);
      return true;
    }
  );
});

test("parseOutput json error names the given source instead of the content", () => {
  assert.throws(
    () => parseOutput("not-json", "json", "readFile", "C:\\data\\in.json"),
    /readFile: C:\\data\\in\.json is not valid JSON/
  );
});

test("parseOutput text drops a leading UTF-8 BOM", () => {
  assert.equal(parseOutput("\uFEFFplain", "text", "test"), "plain");
});

test("parseOutput lines splits CRLF and LF, trims, and drops blank lines", () => {
  assert.deepEqual(parseOutput("﻿a\r\n  b  \n\n\r\nc\n", "lines", "test"), ["a", "b", "c"]);
  assert.deepEqual(parseOutput("", "lines", "test"), []);
});

test("parseOutput treats null or undefined input as empty text", () => {
  assert.equal(parseOutput(undefined, "text", "test"), "");
  assert.deepEqual(parseOutput(null, "lines", "test"), []);
});

test("parseOutput rejects an unknown format", () => {
  assert.throws(() => parseOutput("x", "yaml", "test"), /unknown format "yaml"/);
});

test("stripBom removes only a leading BOM", () => {
  assert.equal(stripBom("﻿abc"), "abc");
  assert.equal(stripBom("abc"), "abc");
});

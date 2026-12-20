"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { toDisplayText } = require("../messageText");

test("toDisplayText returns strings unchanged, including empty ones", () => {
  assert.equal(toDisplayText("hello"), "hello");
  assert.equal(toDisplayText(""), "");
});

test("toDisplayText turns numbers, booleans and bigints into text", () => {
  assert.equal(toDisplayText(404), "404");
  assert.equal(toDisplayText(0), "0");
  assert.equal(toDisplayText(Number.NaN), "NaN");
  assert.equal(toDisplayText(false), "false");
  assert.equal(toDisplayText(10n), "10");
});

test("toDisplayText shows objects and arrays as JSON", () => {
  assert.equal(toDisplayText({ code: 1, items: ["a"] }), '{"code":1,"items":["a"]}');
  assert.equal(toDisplayText([1, 2]), "[1,2]");
  assert.equal(toDisplayText({}), "{}");
});

test("toDisplayText shows null and undefined as their names", () => {
  assert.equal(toDisplayText(null), "null");
  assert.equal(toDisplayText(undefined), "undefined");
});

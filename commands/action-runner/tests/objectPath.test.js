"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { getValueByPath, getOwnValueByPath } = require("../objectPath");

const source = { user: { name: "ana", tags: ["a", "b"], empty: null }, items: [{ id: 7 }], zero: 0 };

test("getValueByPath reads nested fields and array indices, trimming parts and skipping empty ones", () => {
  assert.equal(getValueByPath(source, "user.name"), "ana");
  assert.equal(getValueByPath(source, "items.0.id"), 7);
  assert.equal(getValueByPath(source, " user . tags . 1 "), "b");
  assert.equal(getValueByPath(source, "user..name"), "ana");
  assert.equal(getValueByPath(source, "zero"), 0);
});

test("getValueByPath returns the source itself for an empty path", () => {
  assert.equal(getValueByPath(source, ""), source);
  assert.equal(getValueByPath(source, " . "), source);
});

test("getValueByPath returns undefined past a missing, null or undefined part", () => {
  assert.equal(getValueByPath(source, "user.missing.deep"), undefined);
  assert.equal(getValueByPath(source, "user.empty.deep"), undefined);
  assert.equal(getValueByPath(null, "a"), undefined);
  assert.equal(getValueByPath(undefined, "a.b"), undefined);
});

test("getValueByPath follows inherited properties (templates may read length)", () => {
  assert.equal(getValueByPath(source, "user.tags.length"), 2);
  assert.equal(getValueByPath(source, "user.name.length"), 3);
  assert.equal(typeof getValueByPath(source, "user.constructor"), "function");
});

test("getOwnValueByPath finds own fields and in-range indices, including null and 0 values", () => {
  assert.deepEqual(getOwnValueByPath(source, "user.tags.0"), { found: true, value: "a" });
  assert.deepEqual(getOwnValueByPath(source, "user.empty"), { found: true, value: null });
  assert.deepEqual(getOwnValueByPath(source, "zero"), { found: true, value: 0 });
  assert.deepEqual(getOwnValueByPath(source, ""), { found: true, value: source });
});

test("getOwnValueByPath does not find out-of-range or non-numeric array indices", () => {
  const notFound = { found: false, value: undefined };
  assert.deepEqual(getOwnValueByPath(source, "user.tags.2"), notFound);
  assert.deepEqual(getOwnValueByPath(source, "user.tags.-1"), notFound);
  assert.deepEqual(getOwnValueByPath(source, "user.tags.1.5"), notFound);
  assert.deepEqual(getOwnValueByPath(source, "user.tags.01x"), notFound);
  assert.deepEqual(getOwnValueByPath(source, "items.length"), notFound);
});

test("getOwnValueByPath does not find inherited properties like constructor or __proto__", () => {
  const notFound = { found: false, value: undefined };
  assert.deepEqual(getOwnValueByPath(source, "constructor"), notFound);
  assert.deepEqual(getOwnValueByPath(source, "user.toString"), notFound);
  assert.deepEqual(getOwnValueByPath(source, "__proto__"), notFound);
  assert.deepEqual(getOwnValueByPath(Object.create({ inherited: 1 }), "inherited"), notFound);
});

test("getOwnValueByPath stops at primitives and null", () => {
  const notFound = { found: false, value: undefined };
  assert.deepEqual(getOwnValueByPath(source, "user.name.length"), notFound);
  assert.deepEqual(getOwnValueByPath(source, "user.empty.x"), notFound);
  assert.deepEqual(getOwnValueByPath(null, "a"), notFound);
  assert.deepEqual(getOwnValueByPath("text", "0"), notFound);
});

test("getOwnValueByPath works on objects without a prototype", () => {
  const bare = Object.assign(Object.create(null), { key: "v" });
  assert.deepEqual(getOwnValueByPath({ bare }, "bare.key"), { found: true, value: "v" });
});

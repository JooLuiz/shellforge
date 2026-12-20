"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSteps } = require("../normalizeSteps");

const TOKEN = { tokenPath: "nextPageToken", tokenParam: "nextPageToken" };

function validate(step) {
  return normalizeSteps({ steps: [step] }, "paginate-test");
}

function apiStep(paginate, extra = {}) {
  return { action: "apiRequest", url: "https://x.test/items", paginate, ...extra };
}

test("valid token and link configs pass", () => {
  assert.doesNotThrow(() => validate(apiStep({ ...TOKEN })));
  assert.doesNotThrow(() => validate(apiStep({ type: "token", ...TOKEN, tokenIn: "query", itemsPath: "issues", stopPath: "isLast", maxPages: 1000, onMaxPages: "stop" })));
  assert.doesNotThrow(() => validate(apiStep({ type: "link" })));
  assert.doesNotThrow(() => validate(apiStep({ type: "link", itemsPath: "values", stopPath: "isLastPage", maxPages: 1, onMaxPages: "fail" })));
  assert.doesNotThrow(() => validate(apiStep({ ...TOKEN, tokenIn: "body" }, { method: "post", body: { jql: "x" } })));
});

test("paginate is only allowed on apiRequest", () => {
  assert.throws(() => validate({ action: "shell", command: "echo", paginate: { ...TOKEN } }), /"paginate" is only supported on apiRequest steps/);
});

test("paginate must be an object", () => {
  assert.throws(() => validate(apiStep(true)), /"paginate" must be an object/);
  assert.throws(() => validate(apiStep(["x"])), /"paginate" must be an object/);
  assert.throws(() => validate(apiStep(null)), /"paginate" must be an object/);
});

test("unknown keys and types are rejected", () => {
  assert.throws(() => validate(apiStep({ ...TOKEN, pageSize: 50 })), /unknown key "pageSize"/);
  assert.throws(() => validate(apiStep({ type: "offset" })), /"paginate.type" must be one of: token, link/);
});

test("token pagination requires tokenPath and tokenParam", () => {
  assert.throws(() => validate(apiStep({ tokenParam: "t" })), /"paginate.tokenPath" is required/);
  assert.throws(() => validate(apiStep({ tokenPath: "t" })), /"paginate.tokenParam" is required/);
});

test("path fields must be non-empty strings without templates", () => {
  assert.throws(() => validate(apiStep({ ...TOKEN, itemsPath: "" })), /"paginate.itemsPath" must be a non-empty string/);
  assert.throws(() => validate(apiStep({ ...TOKEN, stopPath: 3 })), /"paginate.stopPath" must be a non-empty string/);
  assert.throws(() => validate(apiStep({ tokenPath: "  ", tokenParam: "t" })), /"paginate.tokenPath" must be a non-empty string/);
  assert.throws(() => validate(apiStep({ ...TOKEN, itemsPath: "{{context.path}}" })), /"paginate.itemsPath" can't use templates/);
});

test("tokenIn must be query or body", () => {
  assert.throws(() => validate(apiStep({ ...TOKEN, tokenIn: "header" })), /"paginate.tokenIn" must be one of: query, body/);
});

test("tokenIn body needs a body method and a JSON object body", () => {
  assert.throws(() => validate(apiStep({ ...TOKEN, tokenIn: "body" }, { body: { a: 1 } })), /requires a method that sends a body/);
  assert.throws(() => validate(apiStep({ ...TOKEN, tokenIn: "body" }, { method: "POST" })), /requires "body" to be a JSON object/);
  assert.throws(() => validate(apiStep({ ...TOKEN, tokenIn: "body" }, { method: "POST", body: "raw" })), /requires "body" to be a JSON object/);
  assert.throws(() => validate(apiStep({ ...TOKEN, tokenIn: "body" }, { method: "POST", body: [1] })), /requires "body" to be a JSON object/);
});

test("token keys are rejected in link mode", () => {
  assert.throws(() => validate(apiStep({ type: "link", tokenPath: "x" })), /"paginate.tokenPath" only applies to "type": "token"/);
  assert.throws(() => validate(apiStep({ type: "link", tokenIn: "query" })), /"paginate.tokenIn" only applies/);
  assert.throws(() => validate(apiStep({ type: "link", tokenPath: "" })), /"paginate.tokenPath" only applies to "type": "token"/);
});

test("maxPages must be a whole number from 1 to 1000", () => {
  for (const maxPages of [0, 1001, 2.5, "10", -1]) {
    assert.throws(() => validate(apiStep({ ...TOKEN, maxPages })), /"paginate.maxPages" must be a whole number from 1 to 1000/);
  }
});

test("onMaxPages must be fail or stop", () => {
  assert.throws(() => validate(apiStep({ ...TOKEN, onMaxPages: "warn" })), /"paginate.onMaxPages" must be one of: fail, stop/);
});

test("paginate can't be used with method HEAD, in any case", () => {
  for (const method of ["HEAD", "head", "Head"]) {
    assert.throws(
      () => validate(apiStep({ ...TOKEN }, { method })),
      /"paginate" can't be used with method HEAD \(it returns no body\)/
    );
  }
  assert.throws(() => validate(apiStep({ type: "link" }, { method: "head" })), /method HEAD/);
  assert.doesNotThrow(() => validate(apiStep({ ...TOKEN }, { method: "get" })));
});

test("the error names the action and step", () => {
  assert.throws(() => validate(apiStep({ type: "nope" })), /paginate-test.*step 1|step 1.*paginate-test/i);
});

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleTransform, describeShape } = require("../handlers/transformHandler");
const { redactSecrets, clearSecrets } = require("../secretRegistry");
const { runSteps } = require("../runSteps");

function collectLogs() {
  const messages = [];
  return { messages, logInfo: (message) => messages.push(message) };
}

test("transform stores the result under storeAs and logs only its shape", async () => {
  const { messages, logInfo } = collectLogs();
  const runtimeContext = { issues: [{ key: "SECRETKEY-1" }, { key: "SECRETKEY-2" }] };

  await handleTransform({}, { expression: "context.issues.map((i) => i.key)", storeAs: "keys" }, logInfo, runtimeContext);

  assert.deepEqual(runtimeContext.keys, ["SECRETKEY-1", "SECRETKEY-2"]);
  assert.deepEqual(messages, ["Stored array(2) in context.keys"]);
});

test("transform hides only the internal call-depth key from the expression", async () => {
  const runtimeContext = { __callDepth: 2, __raw: [1], visible: 1 };

  await handleTransform({}, { expression: "Object.keys(context)", storeAs: "keys" }, () => {}, runtimeContext);

  assert.deepEqual(runtimeContext.keys, ["__raw", "visible"]);
  assert.equal(runtimeContext.__callDepth, 2);
});

test("transform with secret: true masks the result in later logs", async () => {
  clearSecrets();
  const runtimeContext = { token: "abcdefgh-token-value" };

  try {
    await handleTransform(
      {},
      { expression: "{ header: 'Bearer ' + context.token, id: 'nested-identifier' }", storeAs: "auth", secret: true },
      () => {},
      runtimeContext
    );

    assert.equal(redactSecrets(`sent ${runtimeContext.auth.header}`), "sent ***");
    assert.equal(redactSecrets("id nested-identifier"), "id ***");
  } finally {
    clearSecrets();
  }
});

test("transform without secret does not register the result", async () => {
  clearSecrets();
  const runtimeContext = {};

  await handleTransform({}, { expression: "'not-a-secret-value'", storeAs: "value" }, () => {}, runtimeContext);

  assert.equal(redactSecrets("not-a-secret-value"), "not-a-secret-value");
});

test("transform errors that quote a secret env value are redacted", async () => {
  clearSecrets();
  process.env.SF_TRANSFORM_TEST_TOKEN = "super-secret-token-123";

  try {
    const steps = [
      { action: "setVariable", source: "{{env.SF_TRANSFORM_TEST_TOKEN}}", storeAs: "token" },
      { action: "transform", expression: "(() => { throw new Error('bad ' + context.token); })()", storeAs: "out" },
    ];

    await assert.rejects(
      () => runSteps({ runSteps }, steps, () => {}, {}),
      (error) => redactSecrets(error.message) === "[Action Runner] transform: Error: bad ***"
    );
  } finally {
    delete process.env.SF_TRANSFORM_TEST_TOKEN;
    clearSecrets();
  }
});

test("transform sees forEach item and index", async () => {
  const runtimeContext = { list: ["a", "b"], results: [] };
  const steps = [
    {
      action: "forEach",
      list: "{{context.list}}",
      steps: [{ action: "transform", expression: "context.item + context.index", storeAs: "last" }],
    },
  ];

  await runSteps({ runSteps }, steps, () => {}, runtimeContext);

  assert.equal(runtimeContext.last, "b1");
});

test("describeShape names the type without the content", () => {
  assert.equal(describeShape(null), "null");
  assert.equal(describeShape([1, 2, 3]), "array(3)");
  assert.equal(describeShape({ a: 1, b: 2 }), "object(2 keys)");
  assert.equal(describeShape("text"), "string");
  assert.equal(describeShape(5), "number");
  assert.equal(describeShape(true), "boolean");
});

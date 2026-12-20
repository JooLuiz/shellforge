"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { runSteps } = require("../runSteps");
const { describeItem, createFailureRecord, formatFailureSummary } = require("../handlers/forEachFailures");
const { registerSecretValue, clearSecrets } = require("../secretRegistry");

const LONG_SECRET = `tok_${"A".repeat(76)}`;

test("describeItem masks a long secret item before truncating it", (t) => {
  registerSecretValue(LONG_SECRET);
  t.after(() => clearSecrets());

  const label = describeItem(LONG_SECRET);
  assert.equal(label, "***");
  assert.equal(label.includes("tok_"), false);
});

test("describeItem truncates long text after masking a secret inside it", (t) => {
  registerSecretValue("my-secret-value");
  t.after(() => clearSecrets());

  const label = describeItem(`${"x".repeat(10)}my-secret-value${"y".repeat(80)}`);
  assert.equal(label, `${"x".repeat(10)}***${"y".repeat(44)}...`);
});

test("formatFailureSummary never shows a prefix of a long secret item", (t) => {
  registerSecretValue(LONG_SECRET);
  t.after(() => clearSecrets());

  const failure = createFailureRecord(0, LONG_SECRET, true, new Error(`rejected ${LONG_SECRET}`));
  const summary = formatFailureSummary([failure], 1);

  assert.equal(summary.includes("tok_A"), false);
  assert.match(summary, /- iteration 1 \(\*\*\*\): rejected \*\*\*$/);
  assert.equal(failure.error, "rejected ***");
});

test("a forEach over secret items masks them in the thrown summary and stored errors", async (t) => {
  registerSecretValue(LONG_SECRET);
  t.after(() => clearSecrets());

  const runtimeContext = {};
  const step = {
    action: "forEach",
    list: [LONG_SECRET],
    continueOnError: true,
    storeFailuresAs: "failures",
    steps: [{ action: "fail", message: "bad {{context.item}}" }],
  };

  await assert.rejects(
    () => runSteps({ runSteps }, [step], () => {}, runtimeContext),
    (error) => {
      assert.equal(error.message.includes("tok_"), false);
      return true;
    }
  );
  assert.equal(runtimeContext.failures[0].error.includes("tok_"), false);
});

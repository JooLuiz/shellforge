"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { runSteps } = require("../runSteps");
const { interpolateStep } = require("../interpolateContext");
const { registerSecret, clearSecrets } = require("../secretRegistry");

function createResources(executedBranches) {
  const resources = {
    runSteps: async (_resources, steps) => {
      executedBranches.push(steps[0].command);
    },
  };
  return resources;
}

async function runIfElse(fields, runtimeContext) {
  const executedBranches = [];
  const logLines = [];
  const step = {
    action: "ifElse",
    then: [{ action: "shell", command: "then" }],
    else: [{ action: "shell", command: "else" }],
    ...fields,
  };

  await runSteps(createResources(executedBranches), [step], (line) => logLines.push(line), runtimeContext);
  return { executedBranches, logLines };
}

test("exists on a missing variable takes the else branch instead of failing", async () => {
  const { executedBranches } = await runIfElse({ left: "{{context.ticket}}", operator: "exists" }, {});
  assert.deepEqual(executedBranches, ["else"]);
});

test("exists still fails for a missing variable inside a longer string", async () => {
  await assert.rejects(
    () => runIfElse({ left: "id-{{context.ticket}}", operator: "exists" }, {}),
    /variable "\{\{context.ticket\}\}" has no value/
  );
});

test("fileExists and dirExists on a missing variable take the else branch", async () => {
  for (const operator of ["fileExists", "dirExists"]) {
    const { executedBranches } = await runIfElse({ left: "{{context.workspacePath}}", operator }, {});
    assert.deepEqual(executedBranches, ["else"]);
  }
});

test("dirExists still fails for a missing variable inside a longer path", async () => {
  await assert.rejects(
    () => runIfElse({ left: "C:\\ws\\{{context.ticket}}", operator: "dirExists" }, {}),
    /variable "\{\{context.ticket\}\}" has no value/
  );
});

test("other operators still fail on a missing variable", async () => {
  await assert.rejects(
    () => runIfElse({ left: "{{context.count}}", operator: "gt", right: "1" }, {}),
    /variable "\{\{context.count\}\}" has no value/
  );
});

test("a combined condition resolves context values per leaf", async () => {
  const { executedBranches, logLines } = await runIfElse(
    {
      condition: {
        and: [
          { left: "{{context.env}}", operator: "in", right: "{{context.allowed}}" },
          { not: { left: "{{context.name}}", operator: "matches", right: "plan", flags: "i" } },
        ],
      },
    },
    { env: "prod", allowed: ["dev", "prod"], name: "README.md" }
  );

  assert.deepEqual(executedBranches, ["then"]);
  assert.ok(logLines.some((line) => line.includes('Condition "prod" in ["dev","prod"] → true')));
  assert.ok(logLines.some((line) => line.includes("Combined condition → true")));
});

test("or stops before a leaf whose variable is missing", async () => {
  const { executedBranches } = await runIfElse(
    {
      condition: {
        or: [
          { left: "{{context.flag}}", operator: "eq", right: "on" },
          { left: "{{context.neverSet}}", operator: "eq", right: "x" },
        ],
      },
    },
    { flag: "on" }
  );

  assert.deepEqual(executedBranches, ["then"]);
});

test("the exists log line has no right operand", async () => {
  const { logLines } = await runIfElse({ left: "{{context.a}}", operator: "exists" }, { a: "x" });
  assert.ok(logLines.some((line) => line.endsWith('Condition "x" exists → true')));
});

test("interpolateStep allowMissing returns undefined only for whole-field placeholders", () => {
  const resolved = interpolateStep({ left: "{{context.missing}}" }, {}, { allowMissing: true });
  assert.equal(resolved.left, undefined);
  assert.equal(
    interpolateStep({ left: "{{context.missing ?? 'd'}}" }, {}, { allowMissing: true }).left,
    "d"
  );
  assert.throws(
    () => interpolateStep({ left: "a-{{context.missing}}" }, {}, { allowMissing: true }),
    /has no value/
  );
});

test("condition log lines mask a secret that crosses the truncation limit", async (t) => {
  t.after(() => clearSecrets());
  const secret = "tok_SuperSecretValue_1234567890";
  registerSecret(secret);
  // JSON of { pad } is {"pad":"<pad>... so the secret starts a few chars before the 200-char cut.
  const response = { pad: `${"x".repeat(185)}${secret}` };

  const { logLines } = await runIfElse({ left: "{{context.response}}", operator: "exists" }, { response });
  const conditionLine = logLines.find((line) => line.includes("Condition"));

  assert.ok(conditionLine.includes("***"));
  assert.ok(!conditionLine.includes(secret.slice(0, 6)));
});

test("condition log lines mask a secret inside a logged object (JSON-escaped form)", async (t) => {
  t.after(() => clearSecrets());
  const secret = 'p@ss\\word"1';
  registerSecret(secret);

  const { logLines } = await runIfElse(
    { left: "{{context.response}}", operator: "exists" },
    { response: { token: secret } }
  );
  const conditionLine = logLines.find((line) => line.includes("Condition"));

  assert.ok(conditionLine.includes("***"));
  assert.ok(!conditionLine.includes(secret));
  assert.ok(!conditionLine.includes(JSON.stringify(secret).slice(1, -1)));
});

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleShell } = require("../handlers/shellHandler");
const { redactSecrets, clearSecrets } = require("../secretRegistry");

const noopLogInfo = () => {};

test("shell without outputFormat keeps the { stdout, stderr, exitCode } shape", async () => {
  const runtimeContext = {};
  await handleShell({}, { command: "Write-Output 'a'", storeAs: "result" }, noopLogInfo, runtimeContext);
  assert.deepEqual(Object.keys(runtimeContext.result).sort(), ["exitCode", "stderr", "stdout"]);
});

test("shell outputFormat json adds the parsed value next to stdout", async () => {
  const runtimeContext = {};
  await handleShell(
    {},
    { command: "Write-Output '{\"keys\":[\"A-1\",\"A-2\"]}'", outputFormat: "json", storeAs: "result" },
    noopLogInfo,
    runtimeContext
  );

  assert.equal(runtimeContext.result.exitCode, 0);
  assert.equal(typeof runtimeContext.result.stdout, "string");
  assert.deepEqual(runtimeContext.result.parsed, { keys: ["A-1", "A-2"] });
});

test("shell outputFormat lines adds a list of non-empty lines", async () => {
  const runtimeContext = {};
  await handleShell(
    {},
    { command: "Write-Output 'one'; Write-Output ''; Write-Output 'two'", outputFormat: "lines", storeAs: "result" },
    noopLogInfo,
    runtimeContext
  );

  assert.deepEqual(runtimeContext.result.parsed, ["one", "two"]);
});

test("shell outputFormat text stores stdout as parsed", async () => {
  const runtimeContext = {};
  await handleShell(
    {},
    { command: "Write-Output 'plain'", outputFormat: "text", storeAs: "result" },
    noopLogInfo,
    runtimeContext
  );

  assert.equal(runtimeContext.result.parsed, runtimeContext.result.stdout);
});

test("shell with an empty outputFormat behaves as if it were unset", async () => {
  const runtimeContext = {};
  await handleShell({}, { command: "Write-Output 'a'", outputFormat: "", storeAs: "result" }, noopLogInfo, runtimeContext);
  assert.ok(!("parsed" in runtimeContext.result));
});

test("shell outputFormat json fails the step on invalid JSON", async () => {
  await assert.rejects(
    handleShell(
      {},
      { command: "Write-Output 'not json'", outputFormat: "json", storeAs: "result" },
      noopLogInfo,
      {}
    ),
    /shell: output is not valid JSON/
  );
});

test("shell outputFormat with ignoreExitCode logs a warning and omits parsed on invalid JSON", async () => {
  const runtimeContext = {};
  const logs = [];
  await handleShell(
    {},
    { command: "Write-Output 'partial'; exit 3", ignoreExitCode: true, outputFormat: "json", storeAs: "result" },
    (message) => logs.push(message),
    runtimeContext
  );

  assert.equal(runtimeContext.result.exitCode, 3);
  assert.ok(!("parsed" in runtimeContext.result));
  assert.ok(logs.some((message) => message.startsWith("warning:") && message.includes("not valid JSON")));
});

test("shell outputFormat with ignoreExitCode still parses valid output", async () => {
  const runtimeContext = {};
  await handleShell(
    {},
    { command: "Write-Output 'x'; Write-Output 'y'; exit 2", ignoreExitCode: true, outputFormat: "lines", storeAs: "result" },
    noopLogInfo,
    runtimeContext
  );

  assert.deepEqual(runtimeContext.result.parsed, ["x", "y"]);
});

test("shell with secret: true and outputFormat json masks each parsed value", async () => {
  try {
    await handleShell(
      {},
      {
        command: "Write-Output '{\"token\":\"parsed-secret-token\",\"other\":\"x\"}'",
        outputFormat: "json",
        secret: true,
        storeAs: "result",
      },
      noopLogInfo,
      {}
    );

    assert.doesNotMatch(redactSecrets("value=parsed-secret-token"), /parsed-secret-token/);
  } finally {
    clearSecrets();
  }
});

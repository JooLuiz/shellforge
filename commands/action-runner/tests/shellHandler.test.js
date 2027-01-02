"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleShell } = require("../handlers/shellHandler");
const { registerSecret, redactSecrets, clearSecrets } = require("../secretRegistry");
const { WINDOWS_ONLY } = require("./platformSkip");

const noopLogInfo = () => {};

test("shell stores { stdout, stderr, exitCode: 0 } on success", async () => {
  const runtimeContext = {};
  const step = {
    command: "echo hello",
    storeAs: "shellResult",
  };

  await handleShell({}, step, noopLogInfo, runtimeContext);

  assert.ok(runtimeContext.shellResult, "storeAs key must be set in runtimeContext");
  assert.strictEqual(runtimeContext.shellResult.exitCode, 0, "exitCode must be 0 on success");
  assert.ok(typeof runtimeContext.shellResult.stdout === "string", "stdout must be a string");
  assert.ok(typeof runtimeContext.shellResult.stderr === "string", "stderr must be a string");
});

test("shell stores { stdout, stderr, exitCode } with non-zero exitCode when ignoreExitCode is true", async () => {
  const runtimeContext = {};
  const step = {
    command: "exit 1",
    ignoreExitCode: true,
    storeAs: "shellResult",
  };

  await handleShell({}, step, noopLogInfo, runtimeContext);

  assert.ok(runtimeContext.shellResult, "storeAs key must be set in runtimeContext");
  assert.ok(runtimeContext.shellResult.exitCode !== 0, "exitCode must be non-zero on failure");
  assert.ok("stdout" in runtimeContext.shellResult, "stdout must be present");
  assert.ok("stderr" in runtimeContext.shellResult, "stderr must be present");
});

test("shell success and failure paths store the same shape keys", async () => {
  const successContext = {};
  const failureContext = {};

  await handleShell({}, { command: "echo ok", storeAs: "result" }, noopLogInfo, successContext);
  await handleShell(
    {},
    { command: "exit 1", ignoreExitCode: true, storeAs: "result" },
    noopLogInfo,
    failureContext
  );

  const successKeys = Object.keys(successContext.result).sort();
  const failureKeys = Object.keys(failureContext.result).sort();

  assert.deepStrictEqual(successKeys, failureKeys, "success and failure stored shapes must have the same keys");
});

test("shell does not set runtimeContext when storeAs is absent", async () => {
  const runtimeContext = {};
  const step = { command: "echo hello" };

  await handleShell({}, step, noopLogInfo, runtimeContext);

  assert.deepStrictEqual(runtimeContext, {}, "runtimeContext must remain empty when storeAs is absent");
});

test("shell throws when command fails and ignoreExitCode is not set", async () => {
  const step = { command: "exit 1" };

  await assert.rejects(
    () => handleShell({}, step, noopLogInfo, {}),
    /Shell command failed/,
    "must throw when command fails and ignoreExitCode is not set"
  );
});

test("shell joins commands array and supports encoded shell args", { skip: WINDOWS_ONLY }, async () => {
  const runtimeContext = {};
  const loggedMessages = [];

  await handleShell(
    {},
    {
      commands: ["Write-Output hello", "Write-Output world"],
      shellArgs: ["-NoProfile", "-NonInteractive"],
      storeAs: "shellResult",
    },
    (message) => loggedMessages.push(message),
    runtimeContext
  );

  assert.ok(runtimeContext.shellResult);
  assert.match(loggedMessages.join("\n"), /Running shell command/);
});

test("shell logs stdout and stderr on ignored failure", { skip: WINDOWS_ONLY }, async () => {
  const loggedMessages = [];

  await handleShell(
    {},
    {
      command: "Write-Error 'boom'; exit 1",
      ignoreExitCode: true,
    },
    (message) => loggedMessages.push(message),
    {}
  );

  assert.ok(loggedMessages.some((message) => message.includes("stderr:")));
});

test("shell throws when neither command nor commands is provided at runtime", async () => {
  await assert.rejects(
    () => handleShell({}, {}, noopLogInfo, {}),
    /shell step requires "command" or "commands"/
  );
});

test("shell passes step env variables to the process", { skip: WINDOWS_ONLY }, async () => {
  const runtimeContext = {};

  await handleShell(
    {},
    {
      command: "Write-Output $env:SF_TEST_VAR",
      env: { SF_TEST_VAR: "from-step-env" },
      storeAs: "shellResult",
    },
    noopLogInfo,
    runtimeContext
  );

  assert.equal(runtimeContext.shellResult.stdout.trim(), "from-step-env");
});

test("shell passes step env variables when shellArgs use -EncodedCommand", { skip: WINDOWS_ONLY }, async () => {
  const runtimeContext = {};

  await handleShell(
    {},
    {
      command: "Write-Output $env:SF_TEST_VAR",
      shellArgs: ["-NoProfile"],
      env: { SF_TEST_VAR: 42 },
      storeAs: "shellResult",
    },
    noopLogInfo,
    runtimeContext
  );

  assert.equal(runtimeContext.shellResult.stdout.trim(), "42");
});

test("shell logs env variable names but never their values", async () => {
  const loggedMessages = [];

  await handleShell(
    {},
    { command: "echo ok", env: { SF_NAME_ONLY: "value-not-logged" } },
    (message) => loggedMessages.push(message),
    {}
  );

  const allLogs = loggedMessages.join("\n");
  assert.match(allLogs, /with env: SF_NAME_ONLY/);
  assert.doesNotMatch(allLogs, /value-not-logged/);
});

test("shell failure message hides the command line and registered secrets", { skip: WINDOWS_ONLY }, async () => {
  registerSecret("super-secret-value");

  try {
    await assert.rejects(
      () =>
        handleShell(
          {},
          {
            commands: [
              "$token = 'super-secret-value'",
              "[Console]::Error.WriteLine(\"bad $token\")",
              "exit 3",
            ],
            shellArgs: ["-NoProfile"],
          },
          noopLogInfo,
          {}
        ),
      (error) => {
        assert.match(error.message, /Shell command failed: exit code 3/);
        assert.doesNotMatch(error.message, /super-secret-value/);
        assert.doesNotMatch(error.message, /EncodedCommand|\$token/);
        return true;
      }
    );
  } finally {
    clearSecrets();
  }
});

test("shell log lines contain no registered secret once redacted", { skip: WINDOWS_ONLY }, async () => {
  registerSecret("logged-secret-value");
  const redactedLogs = [];

  try {
    await handleShell(
      {},
      { command: "Write-Output 'logged-secret-value'" },
      (message) => redactedLogs.push(redactSecrets(message)),
      {}
    );
  } finally {
    clearSecrets();
  }

  assert.ok(redactedLogs.length > 0);
  assert.ok(redactedLogs.every((message) => !message.includes("logged-secret-value")));
});

test("shell with secret: true masks its stdout in later logs", { skip: WINDOWS_ONLY }, async () => {
  const redactedLogs = [];

  try {
    await handleShell(
      {},
      { command: "Write-Output ('generated-' + 'token-value')", secret: true, storeAs: "tokenResult" },
      (message) => redactedLogs.push(redactSecrets(message)),
      {}
    );
  } finally {
    clearSecrets();
  }

  assert.ok(redactedLogs.some((message) => message.startsWith("stdout:")));
  assert.ok(redactedLogs.every((message) => !message.includes("generated-token-value")));
});

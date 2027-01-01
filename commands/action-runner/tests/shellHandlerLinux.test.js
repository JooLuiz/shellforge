"use strict";

// Real /bin/bash twins of the PowerShell-only shellHandler tests (default shell off Windows,
// the -c argv form with shellArgs).

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleShell } = require("../handlers/shellHandler");
const { registerSecret, redactSecrets, clearSecrets } = require("../secretRegistry");
const { POSIX_ONLY } = require("./platformSkip");

const BASH_TWIN = POSIX_ONLY("bash twin of a PowerShell test; runs on Linux");
const noopLogInfo = () => {};

async function runStored(step, logInfo = noopLogInfo) {
  const runtimeContext = {};
  await handleShell({}, { ...step, storeAs: "result" }, logInfo, runtimeContext);
  return runtimeContext.result;
}

test("bash: shell passes step env variables to the process", { skip: BASH_TWIN }, async () => {
  const result = await runStored({ command: 'echo "$SF_TEST_VAR"', env: { SF_TEST_VAR: "from-step-env" } });
  assert.equal(result.stdout.trim(), "from-step-env");
});

test("bash: shell fails with the exit code and stderr", { skip: BASH_TWIN }, async () => {
  await assert.rejects(
    () => handleShell({}, { command: "echo err >&2; exit 3" }, noopLogInfo, {}),
    /Shell command failed: exit code 3\. stderr: err/
  );
});

test("bash: shellArgs run as [shell, ...shellArgs, -c, command] and keep the quoting", { skip: BASH_TWIN }, async () => {
  const result = await runStored({ command: `echo "a  b" 'c'`, shellArgs: ["-e"] });
  assert.equal(result.stdout.trim(), "a  b c");
});

test("bash: shellArgs pass step env variables to the process", { skip: BASH_TWIN }, async () => {
  const result = await runStored({ command: 'echo "$SF_TEST_VAR"', shellArgs: ["-e"], env: { SF_TEST_VAR: 42 } });
  assert.equal(result.stdout.trim(), "42");
});

test("bash: a missing shell with shellArgs fails to start and is not retryable", { skip: BASH_TWIN }, async () => {
  await assert.rejects(
    () => handleShell({}, { command: "echo hi", shell: "shellforge-missing-shell", shellArgs: ["-e"] }, noopLogInfo, {}),
    (error) => {
      assert.match(error.message, /failed to start shell: ENOENT/);
      assert.equal(error.retryable, false);
      return true;
    }
  );
});

test("bash: shell failure message hides the command line and registered secrets", { skip: BASH_TWIN }, async () => {
  registerSecret("super-secret-value");
  try {
    await assert.rejects(
      () =>
        handleShell(
          {},
          { commands: ["token='super-secret-value'", 'echo "bad $token" >&2', "exit 3"], shellArgs: ["-e"] },
          noopLogInfo,
          {}
        ),
      (error) => {
        assert.match(error.message, /Shell command failed: exit code 3/);
        assert.doesNotMatch(error.message, /super-secret-value|\$token/);
        return true;
      }
    );
  } finally {
    clearSecrets();
  }
});

test("bash: shell with secret: true masks its stdout in later logs", { skip: BASH_TWIN }, async () => {
  const redactedLogs = [];
  try {
    await handleShell(
      {},
      { command: "echo \"generated-\"'token-value'", secret: true, storeAs: "tokenResult" },
      (message) => redactedLogs.push(redactSecrets(message)),
      {}
    );
  } finally {
    clearSecrets();
  }

  assert.ok(redactedLogs.some((message) => message.startsWith("stdout:")));
  assert.ok(redactedLogs.every((message) => !message.includes("generated-token-value")));
});

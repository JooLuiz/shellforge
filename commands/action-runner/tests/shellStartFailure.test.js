"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const os = require("node:os");
const path = require("node:path");
const { handleShell } = require("../handlers/shellHandler");
const { registerSecret, clearSecrets } = require("../secretRegistry");
const { WINDOWS_ONLY } = require("./platformSkip");

const noopLogInfo = () => {};
const missingCwd = path.join(os.tmpdir(), "shellforge-missing-cwd-test", "nope");

async function captureFailure(step) {
  try {
    await handleShell({}, step, noopLogInfo, {});
  } catch (error) {
    return error;
  }

  assert.fail("handleShell must throw");
}

test("shell reports a missing cwd as working directory not found and keeps it retryable", async () => {
  const failure = await captureFailure({ command: "echo hi", cwd: missingCwd });

  assert.equal(
    failure.message,
    `[Action Runner] Shell command failed: working directory not found: "${missingCwd}"`
  );
  assert.notEqual(failure.retryable, false);
});

test("shell stores exitCode 1 for a missing cwd when ignoreExitCode is true", async () => {
  const runtimeContext = {};

  await handleShell(
    {},
    { command: "echo hi", cwd: missingCwd, ignoreExitCode: true, storeAs: "result" },
    noopLogInfo,
    runtimeContext
  );

  assert.equal(runtimeContext.result.exitCode, 1);
  assert.deepEqual(Object.keys(runtimeContext.result).sort(), ["exitCode", "stderr", "stdout"]);
});

test("shell marks a missing shell program (no shellArgs) as not retryable", async () => {
  const failure = await captureFailure({ command: "echo hi", shell: "shellforge-missing-shell.exe" });

  assert.match(failure.message, /failed to start shell: ENOENT/);
  assert.equal(failure.retryable, false);
});

test("shell with shellArgs does not detect a missing shell program as ENOENT (fails as a normal exit code)", { skip: WINDOWS_ONLY }, async () => {
  const failure = await captureFailure({
    command: "echo hi",
    shell: "shellforge-missing-shell.exe",
    shellArgs: ["-NoProfile"],
  });

  assert.match(failure.message, /Shell command failed: exit code \d+/);
  assert.doesNotMatch(failure.message, /ENOENT/);
  assert.notEqual(failure.retryable, false);
});

test("shell reports an empty env name as invalid input and marks it not retryable", { skip: WINDOWS_ONLY }, async () => {
  const failure = await captureFailure({ command: "echo hi", shell: "cmd.exe", env: { "": "x" } });

  assert.match(failure.message, /Shell command failed: invalid shell input: spawn EINVAL/);
  assert.doesNotMatch(failure.message, /exit code unknown/);
  assert.equal(failure.retryable, false);
});

test("shell reports a NUL byte in an env value without echoing the value", async () => {
  const failure = await captureFailure({ command: "echo hi", env: { TOKEN: "top\u0000secret" } });

  assert.match(failure.message, /invalid shell input: .*options\.env\['TOKEN'\].*null bytes/);
  assert.doesNotMatch(failure.message, /secret/);
  assert.equal(failure.retryable, false);
});

test("shell keeps the full storeAs shape for invalid input when ignoreExitCode is true", async () => {
  const runtimeContext = {};

  await handleShell(
    {},
    { command: "echo h\u0000i", ignoreExitCode: true, storeAs: "result" },
    noopLogInfo,
    runtimeContext
  );

  assert.deepEqual(runtimeContext.result, { stdout: "", stderr: "", exitCode: 1 });
});

test("shell logs why an invalid input was ignored with ignoreExitCode", async () => {
  const logs = [];

  await handleShell(
    {},
    { command: "echo h\u0000i", ignoreExitCode: true },
    (message) => logs.push(message),
    {}
  );

  const ignoredLine = logs.find((message) => message.startsWith("Ignoring shell failure: "));
  assert.match(ignoredLine, /^Ignoring shell failure: invalid shell input: /);
  assert.doesNotMatch(ignoredLine, /Action Runner|Shell command failed|stderr:/);
});

test("shell masks secrets in the ignored failure log line", async () => {
  const secretFolder = "ignored-cwd-secret-value";
  const secretCwd = path.join(os.tmpdir(), "shellforge-missing-cwd-test", secretFolder);
  const logs = [];
  registerSecret(secretFolder);

  try {
    await handleShell(
      {},
      { command: "echo hi", cwd: secretCwd, ignoreExitCode: true, storeAs: "result" },
      (message) => logs.push(message),
      {}
    );
  } finally {
    clearSecrets();
  }

  const ignoredLine = logs.find((message) => message.startsWith("Ignoring shell failure: "));
  assert.match(ignoredLine, /^Ignoring shell failure: working directory not found: ".*\*\*\*"$/);
  assert.doesNotMatch(ignoredLine, new RegExp(secretFolder));
});

test("shell does not log an ignored plain exit code as a failure", { skip: WINDOWS_ONLY }, async () => {
  const logs = [];

  await handleShell(
    {},
    { command: "exit 3", shell: "cmd.exe", ignoreExitCode: true, storeAs: "result" },
    (message) => logs.push(message),
    {}
  );

  assert.ok(!logs.some((message) => message.startsWith("Ignoring shell failure")));
});

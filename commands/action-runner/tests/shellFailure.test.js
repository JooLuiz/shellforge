"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const os = require("node:os");
const path = require("node:path");
const {
  buildFailureMessage,
  buildFailureReason,
  isMissingWorkingDirectory,
  resolveExitCode,
} = require("../handlers/shellFailure");
const { registerSecret, clearSecrets } = require("../secretRegistry");

test("buildFailureMessage reports a timeout with the step timeout and signal", () => {
  const message = buildFailureMessage(
    { error: { killed: true, signal: "SIGTERM", code: null }, elapsedMs: 5003 },
    { timeout: 5000 }
  );

  assert.match(message, /timed out after 5000ms \(signal SIGTERM\)/);
});

test("buildFailureMessage reports a kill signal when killed before the timeout", () => {
  const message = buildFailureMessage(
    { error: { killed: true, signal: "SIGTERM", code: null }, elapsedMs: 2000 },
    { timeout: 600000 }
  );

  assert.match(message, /killed by signal SIGTERM/);
  assert.doesNotMatch(message, /timed out/);
});

test("buildFailureMessage reports a kill signal when no timeout is set", () => {
  const message = buildFailureMessage({ error: { killed: true, signal: "SIGKILL", code: null } }, {});

  assert.match(message, /killed by signal SIGKILL/);
});

test("buildFailureMessage reports maxBuffer overflow with the configured size", () => {
  const message = buildFailureMessage(
    { error: { code: "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" } },
    { maxBuffer: 2048 }
  );

  assert.match(message, /output exceeded maxBuffer \(2048 bytes\)/);
});

test("buildFailureMessage reports spawn errors by code", () => {
  const message = buildFailureMessage({ error: { code: "ENOENT" } }, {});

  assert.match(message, /failed to start shell: ENOENT/);
});

test("buildFailureMessage reports a missing cwd instead of a spawn error", () => {
  const missingCwd = path.join(os.tmpdir(), "shellforge-missing-cwd-test", "nope");
  const message = buildFailureMessage({ error: { code: "ENOENT" } }, { cwd: missingCwd });

  assert.equal(message, `[Action Runner] Shell command failed: working directory not found: "${missingCwd}"`);
});

test("buildFailureMessage reports ENOENT as a spawn error when cwd exists", () => {
  const message = buildFailureMessage({ error: { code: "ENOENT" } }, { cwd: os.tmpdir() });

  assert.match(message, /failed to start shell: ENOENT/);
});

test("buildFailureMessage masks registered secrets in a missing cwd", () => {
  registerSecret("cwd-secret-value");

  try {
    const message = buildFailureMessage(
      { error: { code: "ENOENT" } },
      { cwd: path.join(os.tmpdir(), "cwd-secret-value") }
    );

    assert.match(message, /working directory not found/);
    assert.doesNotMatch(message, /cwd-secret-value/);
  } finally {
    clearSecrets();
  }
});

test("buildFailureMessage reports invalid input without the received value", () => {
  const message = buildFailureMessage(
    {
      error: {
        code: "ERR_INVALID_ARG_VALUE",
        message: "The property 'options.env['A']' must be a string without null bytes. Received 'top-secret'",
      },
      invalidInput: true,
    },
    {}
  );

  assert.equal(
    message,
    "[Action Runner] Shell command failed: invalid shell input: " +
      "The property 'options.env['A']' must be a string without null bytes"
  );
});

test("isMissingWorkingDirectory is true only for ENOENT with a cwd that is not a folder", () => {
  const missingCwd = path.join(os.tmpdir(), "shellforge-missing-cwd-test");

  assert.equal(isMissingWorkingDirectory({ code: "ENOENT" }, { cwd: missingCwd }), true);
  assert.equal(isMissingWorkingDirectory({ code: "ENOENT" }, { cwd: os.tmpdir() }), false);
  assert.equal(isMissingWorkingDirectory({ code: "ENOENT" }, {}), false);
  assert.equal(isMissingWorkingDirectory({ code: 1 }, { cwd: missingCwd }), false);
});

test("buildFailureMessage reports the numeric exit code and stderr", () => {
  const message = buildFailureMessage({ error: { code: 3 }, stderr: " boom \n" }, {});

  assert.equal(message, "[Action Runner] Shell command failed: exit code 3. stderr: boom");
});

test("buildFailureMessage masks registered secrets in stderr", () => {
  registerSecret("stderr-secret");

  try {
    const message = buildFailureMessage({ error: { code: 1 }, stderr: "bad stderr-secret" }, {});

    assert.doesNotMatch(message, /stderr-secret/);
  } finally {
    clearSecrets();
  }
});

test("resolveExitCode returns numeric codes and falls back to 1", () => {
  assert.equal(resolveExitCode({ code: 4 }), 4);
  assert.equal(resolveExitCode({ code: null, killed: true }), 1);
  assert.equal(resolveExitCode({ code: "ENOENT" }), 1);
  assert.equal(resolveExitCode(undefined), 1);
});

test("buildFailureReason returns only the masked reason, without prefix or stderr", () => {
  registerSecret("reason-secret-value");
  try {
    const reason = buildFailureReason(
      { error: { killed: true, signal: "SIGTERM" }, elapsedMs: 1500, stderr: "boom reason-secret-value" },
      { timeout: 1000, cwd: "reason-secret-value" }
    );
    assert.equal(reason, "timed out after 1000ms (signal SIGTERM)");
    assert.equal(
      buildFailureReason({ error: { code: "EINVAL", message: "bad reason-secret-value" }, invalidInput: true }),
      "invalid shell input: bad ***"
    );
  } finally {
    clearSecrets();
  }
});

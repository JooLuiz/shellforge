"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { buildFailureMessage, resolveExitCode } = require("../handlers/shellFailure");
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

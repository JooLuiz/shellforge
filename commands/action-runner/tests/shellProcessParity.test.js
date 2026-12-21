"use strict";

// Pins the results the shell step had with child_process.exec (written and passing before the
// switch to spawn): stored shape, exit codes, timeout, maxBuffer, invalid input and decoding.

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleShell } = require("../handlers/shellHandler");
const { isNotRetryable } = require("../stepRetry");
const { emitterStep } = require("./fixtures/shellEmitterCommand");

const noopLogInfo = () => {};

async function runStored(step) {
  const runtimeContext = {};
  await handleShell({}, { ...step, storeAs: "result" }, noopLogInfo, runtimeContext);
  return runtimeContext.result;
}

async function captureFailure(step) {
  try {
    await handleShell({}, step, noopLogInfo, {});
  } catch (error) {
    return error;
  }
  assert.fail("handleShell must throw");
}

test("parity: success stores exact stdout, stderr and exitCode 0", async () => {
  const result = await runStored(emitterStep("exit", [0, "out-text", "err-text"]));
  assert.deepStrictEqual(result, { stdout: "out-text", stderr: "err-text", exitCode: 0 });
});

test("parity: non-zero exit with ignoreExitCode stores the exit code and output", async () => {
  const result = await runStored(emitterStep("exit", [3, "partial", "bad"], { ignoreExitCode: true }));
  assert.deepStrictEqual(result, { stdout: "partial", stderr: "bad", exitCode: 3 });
});

test("parity: non-zero exit fails with the exit code and stderr", async () => {
  const error = await captureFailure(emitterStep("exit", [3, "", "bad thing"]));
  assert.equal(error.message, "[Action Runner] Shell command failed: exit code 3. stderr: bad thing");
  assert.equal(isNotRetryable(error), false);
});

test("parity: timeout fails with the timeout and signal", async () => {
  const error = await captureFailure(emitterStep("sleep", [5000], { timeout: 300 }));
  assert.match(error.message, /^\[Action Runner\] Shell command failed: timed out after 300ms \(signal SIGTERM\)/);
  assert.equal(error.cause.error.killed, true);
  assert.equal(error.cause.error.code, null);
});

test("parity: timeout with ignoreExitCode stores exitCode 1 and logs the reason", async () => {
  const logs = [];
  const runtimeContext = {};
  await handleShell(
    {},
    emitterStep("sleep", [5000], { timeout: 300, ignoreExitCode: true, storeAs: "result" }),
    (message) => logs.push(message),
    runtimeContext
  );
  assert.equal(runtimeContext.result.exitCode, 1);
  assert.deepStrictEqual(Object.keys(runtimeContext.result).sort(), ["exitCode", "stderr", "stdout"]);
  assert.ok(logs.some((message) => /Ignoring shell failure: timed out after 300ms/.test(message)));
});

test("parity: stdout over maxBuffer fails with the maxBuffer reason", async () => {
  const error = await captureFailure(emitterStep("big", [500, "stdout"], { maxBuffer: 100 }));
  assert.equal(error.message, "[Action Runner] Shell command failed: output exceeded maxBuffer (100 bytes)");
  assert.equal(error.cause.error.code, "ERR_CHILD_PROCESS_STDIO_MAXBUFFER");
});

test("parity: stderr over maxBuffer fails with the maxBuffer reason", async () => {
  const error = await captureFailure(emitterStep("big", [500, "stderr"], { maxBuffer: 100 }));
  assert.match(error.message, /^\[Action Runner\] Shell command failed: output exceeded maxBuffer \(100 bytes\)/);
});

test("parity: maxBuffer overflow with ignoreExitCode stores output cut at maxBuffer", async () => {
  const result = await runStored(emitterStep("big", [500, "stdout"], { maxBuffer: 100, ignoreExitCode: true }));
  assert.deepStrictEqual(result, { stdout: "x".repeat(100), stderr: "", exitCode: 1 });
});

test("parity: an invalid maxBuffer is invalid input, not retryable, without the value", async () => {
  const error = await captureFailure(emitterStep("out", ["ok"], { maxBuffer: -1 }));
  assert.match(error.message, /Shell command failed: invalid shell input: The value of "options\.maxBuffer" is out of range/);
  assert.doesNotMatch(error.message, /Received/);
  assert.equal(isNotRetryable(error), true);
});

test("parity: a non-integer timeout is invalid input, not retryable, without the value", async () => {
  const error = await captureFailure(emitterStep("out", ["ok"], { timeout: 1.5 }));
  assert.match(error.message, /Shell command failed: invalid shell input: The value of "timeout" is out of range/);
  assert.doesNotMatch(error.message, /Received/);
  assert.equal(isNotRetryable(error), true);
});

test("parity: invalid input with ignoreExitCode keeps the stored shape", async () => {
  const result = await runStored(emitterStep("out", ["ok"], { maxBuffer: -1, ignoreExitCode: true }));
  assert.deepStrictEqual(result, { stdout: "", stderr: "", exitCode: 1 });
});

test("parity: output is decoded as UTF-8, also when a character is split across chunks", async () => {
  // "é" is C3 A9 in UTF-8; the two bytes arrive in separate writes.
  const result = await runStored(emitterStep("splitBytes", ["61c3", "a962"]));
  assert.equal(result.stdout, "aéb");
});

test("parity: a shell that isn't a string runs under the system shell (cmd.exe)", async () => {
  const result = await runStored({ ...emitterStep("out", ["via-cmd"]), shell: false });
  assert.deepStrictEqual(result, { stdout: "via-cmd", stderr: "", exitCode: 0 });
});

test("parity: invalid UTF-8 bytes become replacement characters", async () => {
  const result = await runStored(emitterStep("splitBytes", ["e9", "21"]));
  assert.equal(result.stdout, "�!");
});

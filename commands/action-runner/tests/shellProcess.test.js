"use strict";

// shellProcess with a fake child process, for the cases a real process can't hit on demand.

const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");
const { runShellProcess, setShellSpawnForTests } = require("../handlers/shellProcess");
const secretRegistry = require("../secretRegistry");

function createFakeChild({ killThrows = false, closeOnKill = true } = {}) {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.killed = false;
  child.killSignals = [];
  child.kill = (signal) => {
    if (killThrows) {
      throw Object.assign(new Error("kill failed"), { code: "EPERM" });
    }
    child.killSignals.push(signal);
    child.killed = true;
    if (closeOnKill) {
      setImmediate(() => child.emit("close", null, signal));
    }
    return true;
  };
  return child;
}

function useFakeChild(t, options) {
  const child = createFakeChild(options);
  const calls = [];
  setShellSpawnForTests((command, spawnOptions) => {
    calls.push({ command, spawnOptions });
    return child;
  });
  t.after(() => setShellSpawnForTests(null));
  return { child, calls };
}

const settle = (promise) => promise.then((value) => ({ value }), (failure) => ({ failure }));
const tick = () => new Promise((resolve) => setImmediate(resolve));

test("shellProcess passes the command and options to spawn without timeout or maxBuffer", async (t) => {
  const { child, calls } = useFakeChild(t);
  const running = runShellProcess("echo hi", { cwd: "C:\\x", shell: "cmd.exe", windowsHide: true, timeout: 0, maxBuffer: 10 });
  child.emit("close", 0, null);
  await running;
  assert.deepStrictEqual(calls, [{ command: "echo hi", spawnOptions: { cwd: "C:\\x", shell: "cmd.exe", windowsHide: true } }]);
});

test("shellProcess spawns the program directly with options.args and no shell", async (t) => {
  const child = createFakeChild();
  const calls = [];
  setShellSpawnForTests((...spawnArgs) => {
    calls.push(spawnArgs);
    return child;
  });
  t.after(() => setShellSpawnForTests(null));
  const running = runShellProcess("/bin/zsh", { args: ["-c", "echo"], cwd: "/tmp", timeout: 0, maxBuffer: 10 });
  child.emit("close", 0, null);
  await running;
  assert.deepStrictEqual(calls, [["/bin/zsh", ["-c", "echo"], { cwd: "/tmp", shell: false }]]);
});

test("shellProcess uses the system shell for a shell that isn't a string, like exec", async (t) => {
  for (const shell of [false, undefined, 0, true]) {
    const { child, calls } = useFakeChild(t);
    const running = runShellProcess("echo hi", { shell });
    child.emit("close", 0, null);
    await running;
    assert.equal(calls[0].spawnOptions.shell, true, `shell ${String(shell)}`);
  }
});

test("shellProcess keeps a string shell, also an empty one", async (t) => {
  for (const shell of ["powershell.exe", ""]) {
    const { child, calls } = useFakeChild(t);
    const running = runShellProcess("echo hi", { shell });
    child.emit("close", 0, null);
    await running;
    assert.equal(calls[0].spawnOptions.shell, shell);
  }
});

test("shellProcess still collects output when a line callback throws", async (t) => {
  const { child } = useFakeChild(t);
  let calls = 0;
  const running = runShellProcess("x", {}, {
    onStdoutLine: () => {
      calls += 1;
      throw new Error("printing failed");
    },
  });
  child.stdout.write("one\ntwo\n");
  child.stdout.write("tail");
  await tick();
  child.emit("close", 0, null);
  assert.deepStrictEqual(await running, { stdout: "one\ntwo\ntail", stderr: "", exitCode: 0 });
  assert.equal(calls, 3);
});

test("shellProcess stops live lines but keeps collecting when line splitting throws", async (t) => {
  const { child } = useFakeChild(t);
  const lines = [];
  const running = runShellProcess("x", {}, { onStdoutLine: (line) => lines.push(line) });
  child.stdout.write("before\n");
  await tick();

  t.mock.method(secretRegistry, "getRegisteredSecrets", () => {
    throw new Error("registry broken");
  });
  // The complete line is printed, then the long-line check throws and live printing stops.
  child.stdout.write("during\n");
  await tick();
  child.stdout.write("after\n");
  await tick();
  child.emit("close", 0, null);

  assert.deepStrictEqual(await running, { stdout: "before\nduring\nafter\n", stderr: "", exitCode: 0 });
  assert.deepStrictEqual(lines, ["before", "during"]);
});

test("shellProcess resolves with decoded stdout and stderr on exit code 0", async (t) => {
  const { child } = useFakeChild(t);
  const running = runShellProcess("x", { maxBuffer: 100 });
  child.stdout.write(Buffer.from([0x61, 0xc3]));
  child.stdout.write(Buffer.from([0xa9]));
  child.stderr.write("warn");
  await tick();
  child.emit("close", 0, null);
  assert.deepStrictEqual(await running, { stdout: "aé", stderr: "warn", exitCode: 0 });
});

test("shellProcess counts maxBuffer in UTF-8 bytes, cuts the output and kills the process", async (t) => {
  const { child } = useFakeChild(t);
  const lines = [];
  const running = settle(runShellProcess("x", { maxBuffer: 5 }, { onStdoutLine: (line) => lines.push(line) }));
  child.stdout.write("ab\né");
  child.stdout.write("cdef\nmore\n");
  const { failure } = await running;
  assert.equal(failure.error.code, "ERR_CHILD_PROCESS_STDIO_MAXBUFFER");
  assert.equal(failure.error.message, "stdout maxBuffer length exceeded");
  assert.equal(failure.stdout, "ab\né");
  // The cut last line isn't printed live (it could end halfway through a secret).
  assert.deepStrictEqual(lines, ["ab"]);
  assert.deepStrictEqual(child.killSignals, ["SIGTERM"]);
});

test("shellProcess reports a stderr overflow with the stderr name", async (t) => {
  const { child } = useFakeChild(t);
  const running = settle(runShellProcess("x", { maxBuffer: 2 }));
  child.stderr.write("abc");
  const { failure } = await running;
  assert.equal(failure.error.message, "stderr maxBuffer length exceeded");
  assert.equal(failure.stderr, "ab");
});

test("shellProcess kills on timeout and reports killed with the signal", async (t) => {
  const { child } = useFakeChild(t);
  const { failure } = await settle(runShellProcess("x", { timeout: 20, maxBuffer: 100 }));
  assert.deepStrictEqual(child.killSignals, ["SIGTERM"]);
  assert.equal(failure.error.code, null);
  assert.equal(failure.error.killed, true);
  assert.equal(failure.error.signal, "SIGTERM");
  assert.ok(failure.elapsedMs >= 15);
});

test("shellProcess reports a non-zero exit code without the command in the message", async (t) => {
  const { child } = useFakeChild(t);
  const running = settle(runShellProcess("secret-command", { maxBuffer: 100 }));
  child.emit("close", 2, null);
  const { failure } = await running;
  assert.equal(failure.error.code, 2);
  assert.equal(failure.error.killed, false);
  assert.equal(failure.error.signal, null);
  assert.doesNotMatch(failure.error.message, /secret-command/);
});

test("shellProcess finishes once when an error is followed by close", async (t) => {
  const { child } = useFakeChild(t);
  const running = settle(runShellProcess("x", {}));
  child.emit("error", Object.assign(new Error("spawn nope ENOENT"), { code: "ENOENT" }));
  child.emit("close", -4058, null);
  const { failure } = await running;
  assert.equal(failure.error.code, "ENOENT");
});

test("shellProcess reports a failing kill as the error", async (t) => {
  useFakeChild(t, { killThrows: true });
  const { failure } = await settle(runShellProcess("x", { timeout: 10 }));
  assert.equal(failure.error.code, "EPERM");
});

test("shellProcess rejects invalid limits before starting, like exec", async (t) => {
  const { calls } = useFakeChild(t);
  for (const [options, pattern] of [
    [{ timeout: -1 }, /^The value of "timeout" is out of range\. It must be an unsigned integer\. Received -1$/],
    [{ timeout: "5" }, /"timeout" is out of range/],
    [{ maxBuffer: Number.NaN }, /^The value of "options\.maxBuffer" is out of range\. It must be a positive number\. Received NaN$/],
  ]) {
    const { failure } = await settle(runShellProcess("x", options));
    assert.equal(failure.invalidInput, true);
    assert.equal(failure.error.code, "ERR_OUT_OF_RANGE");
    assert.match(failure.error.message, pattern);
  }
  assert.equal(calls.length, 0);
});

test("shellProcess gives stdout and stderr lines to their callbacks while running", async (t) => {
  const { child } = useFakeChild(t);
  const seen = [];
  const running = runShellProcess("x", {}, {
    onStdoutLine: (line) => seen.push(`out:${line}`),
    onStderrLine: (line) => seen.push(`err:${line}`),
  });
  child.stdout.write("first\n");
  await tick();
  assert.deepStrictEqual(seen, ["out:first"]);
  child.stderr.write("oops\r\n");
  child.stdout.write("tail");
  await tick();
  child.emit("close", 0, null);
  await running;
  assert.deepStrictEqual(seen, ["out:first", "err:oops", "out:tail"]);
});

test("shellProcess does not print the unfinished last line after a timeout kill, but stores it", async (t) => {
  const { child } = useFakeChild(t);
  const lines = [];
  const running = settle(runShellProcess("x", { timeout: 20 }, { onStdoutLine: (line) => lines.push(line) }));
  child.stdout.write("done\npartial");
  const { failure } = await running;
  assert.equal(failure.error.killed, true);
  assert.equal(failure.stdout, "done\npartial");
  assert.deepStrictEqual(lines, ["done"]);
  assert.deepStrictEqual(failure.unprinted, { stdout: "partial", stderr: "" });
});

test("shellProcess hands back no unprinted text without line callbacks", async (t) => {
  const { child } = useFakeChild(t);
  const running = settle(runShellProcess("x", { timeout: 20 }));
  child.stdout.write("done\npartial");
  const { failure } = await running;
  assert.equal(failure.error.killed, true);
  assert.equal("unprinted" in failure, false);
});

test("shellProcess still prints the unfinished last line on a plain non-zero exit", async (t) => {
  const { child } = useFakeChild(t);
  const lines = [];
  const running = settle(runShellProcess("x", {}, { onStdoutLine: (line) => lines.push(line) }));
  child.stdout.write("done\nlast words");
  await tick();
  child.emit("close", 1, null);
  const { failure } = await running;
  assert.equal(failure.error.code, 1);
  assert.deepStrictEqual(lines, ["done", "last words"]);
});

test("shellProcess keeps the maxBuffer error when an error event follows the kill", async (t) => {
  const { child } = useFakeChild(t, { closeOnKill: false });
  const running = settle(runShellProcess("x", { maxBuffer: 2 }));
  child.stdout.write("abc");
  await tick();
  child.emit("error", Object.assign(new Error("kill failed"), { code: "EPERM" }));
  child.emit("close", null, null);
  const { failure } = await running;
  assert.equal(failure.error.code, "ERR_CHILD_PROCESS_STDIO_MAXBUFFER");
});

test("shellProcess keeps the maxBuffer error when the kill throws", async (t) => {
  useFakeChild(t, { killThrows: true }).child.stdout.write("abc");
  const { failure } = await settle(runShellProcess("x", { maxBuffer: 2 }));
  assert.equal(failure.error.code, "ERR_CHILD_PROCESS_STDIO_MAXBUFFER");
});

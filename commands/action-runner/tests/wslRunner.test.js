"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const { runWslScript, buildWslArgs, buildWslEnv, setWslLauncherForTests, BOOTSTRAP_COMMAND } = require("../wsl/wslRunner");
const { toWslFailure, isWslSuccess } = require("../wsl/wslErrors");
const { WSL_EXIT_CODES, buildScript, SCRIPT_PRELUDE } = require("../wsl/wslExitCodes");
const { isNotRetryable } = require("../stepRetry");
const { withFakeWsl } = require("./wslFakeLauncher");

const PREFIX = "[Action Runner] test:";
const result = (fields) => ({ stdout: Buffer.alloc(0), stderr: "", exitCode: 0, spawnError: null, inputError: null, ...fields });

test("buildWslArgs passes the script through the environment, not the command line", () => {
  assert.deepEqual(buildWslArgs(null), ["--cd", "/", "-e", "sh", "-c", BOOTSTRAP_COMMAND]);
  assert.deepEqual(buildWslArgs("Ubuntu").slice(0, 2), ["-d", "Ubuntu"]);
  assert.equal(BOOTSTRAP_COMMAND, 'eval "$SFW_SCRIPT"');
});

test("buildWslEnv forwards the values with WSLENV and asks for UTF-8 messages", () => {
  const env = buildWslEnv({ SFW_PATH: "/x", SFW_SCRIPT: "true" }, { PATH: "p", WslEnv: "KEEP/u" });
  assert.equal(env.SFW_PATH, "/x");
  assert.equal(env.WslEnv, "KEEP/u:SFW_PATH/u:SFW_SCRIPT/u");
  assert.equal(env.WSL_UTF8, "1");
  assert.equal(env.PATH, "p");
});

test("buildScript starts with the prelude", () => {
  assert.ok(buildScript("echo hi").startsWith(SCRIPT_PRELUDE));
  assert.match(SCRIPT_PRELUDE, /LC_ALL=C/);
});

test("runWslScript sends the script, values and stdin, and collects the output", async () => {
  await withFakeWsl(
    ({ env, input }) => ({ exitCode: 0, stdout: `${env.SFW_A}|${input.toString("utf8")}`, stderr: "warn" }),
    async (fake) => {
      const output = await runWslScript({ script: "S", env: { SFW_A: "a" }, distro: "Ubuntu", input: "in" });
      assert.equal(output.stdout.toString("utf8"), "a|in");
      assert.equal(output.stderr, "warn");
      assert.equal(output.exitCode, 0);
      assert.equal(fake.calls[0].distro, "Ubuntu");
      assert.equal(fake.calls[0].env.SFW_SCRIPT, "S");
      assert.equal(isWslSuccess(output), true);
    }
  );
});

test("runWslScript pipes a stream to stdin and reports a stream error", async () => {
  await withFakeWsl(({ input }) => ({ stdout: input }), async () => {
    const output = await runWslScript({ script: "S", input: Readable.from([Buffer.from("ab"), Buffer.from("c")]) });
    assert.equal(output.stdout.toString("utf8"), "abc");
  });

  const failing = new Readable({
    read() {
      this.destroy(new Error("network down"));
    },
  });
  await withFakeWsl(() => ({ exitCode: 1 }), async () => {
    const output = await runWslScript({ script: "S", input: failing });
    assert.equal(output.inputError.message, "network down");
    assert.equal(isWslSuccess(output), false);
  });
});

test("runWslScript reports a launcher that throws or fails to start", async () => {
  setWslLauncherForTests(() => {
    throw new Error("boom");
  });
  try {
    const output = await runWslScript({ script: "S" });
    assert.equal(output.spawnError.message, "boom");
    assert.equal(output.exitCode, null);
  } finally {
    setWslLauncherForTests(null);
  }

  const missing = Object.assign(new Error("spawn wsl.exe ENOENT"), { code: "ENOENT" });
  await withFakeWsl(() => ({ spawnError: missing }), async () => {
    const output = await runWslScript({ script: "S" });
    assert.equal(output.spawnError, missing);
  });
});

test("toWslFailure: wsl.exe missing and unknown distros are final", () => {
  const missing = toWslFailure(result({ spawnError: Object.assign(new Error("x"), { code: "ENOENT" }), exitCode: null }), { prefix: PREFIX });
  assert.equal(missing.message, `${PREFIX} wsl.exe was not found (is WSL installed?)`);
  assert.equal(isNotRetryable(missing), true);

  const otherSpawn = toWslFailure(result({ spawnError: new Error("EAGAIN"), exitCode: null }), { prefix: PREFIX });
  assert.match(otherSpawn.message, /can't start wsl.exe: EAGAIN/);
  assert.equal(isNotRetryable(otherSpawn), false);

  const distro = toWslFailure(result({ exitCode: 127, stderr: "Não há distribuição\nWsl/Service/WSL_E_DISTRO_NOT_FOUND" }), { prefix: PREFIX, distro: "Nope" });
  assert.equal(distro.message, `${PREFIX} WSL distro "Nope" was not found (see "wsl -l")`);
  assert.equal(isNotRetryable(distro), true);
  assert.match(toWslFailure(result({ exitCode: 1, stderr: "WSL_E_DEFAULT_DISTRO_NOT_FOUND" }), { prefix: PREFIX }).message, /default WSL distro/);
});

test("toWslFailure: wsl.exe's own distro error on stdout (real wsl.exe, exit 0xFFFFFFFF) is final", () => {
  const stdout = Buffer.from("Não há distribuição com o nome fornecido.\r\nCódigo de erro: Wsl/Service/WSL_E_DISTRO_NOT_FOUND\r\n", "utf8");
  const distro = toWslFailure(result({ exitCode: 4294967295, stdout }), { prefix: PREFIX, distro: "Nope" });
  assert.equal(distro.message, `${PREFIX} WSL distro "Nope" was not found (see "wsl -l")`);
  assert.equal(isNotRetryable(distro), true);

  const defaultDistro = toWslFailure(result({ exitCode: -1, stdout: Buffer.from("WSL_E_DEFAULT_DISTRO_NOT_FOUND") }), { prefix: PREFIX });
  assert.match(defaultDistro.message, /default WSL distro was not found/);
});

test("toWslFailure: a script's stdout is never read as a wsl.exe error", () => {
  const stdout = Buffer.from("file content mentioning WSL_E_DISTRO_NOT_FOUND");
  const error = toWslFailure(result({ exitCode: 1, stdout }), { prefix: PREFIX, distro: "Ubuntu" });
  assert.equal(error.message, `${PREFIX} WSL command failed (WSL distro "Ubuntu"): exit code 1`);
  assert.equal(isNotRetryable(error), false);
});

test("toWslFailure: other wsl.exe failures show wsl.exe's stdout message on one line", () => {
  const stdout = Buffer.from("The virtual machine could not be started.\r\nError code: Wsl/Service/CreateInstance/E_FAIL\r\n");
  const error = toWslFailure(result({ exitCode: 4294967295, stdout }), { prefix: PREFIX });
  assert.equal(
    error.message,
    `${PREFIX} WSL command failed (default WSL distro): The virtual machine could not be started. Error code: Wsl/Service/CreateInstance/E_FAIL`
  );
  assert.equal(isNotRetryable(error), false);

  const long = toWslFailure(result({ exitCode: 4294967295, stdout: Buffer.from("x".repeat(1000)) }), { prefix: PREFIX });
  assert.ok(long.message.endsWith(`: ${"x".repeat(300)}`));
});

test("toWslFailure maps script exit codes to file error codes", () => {
  const cases = [
    [WSL_EXIT_CODES.ENOENT, "ENOENT"],
    [WSL_EXIT_CODES.ENOTDIR, "ENOTDIR"],
    [WSL_EXIT_CODES.EISDIR, "EISDIR"],
    [WSL_EXIT_CODES.EEXIST, "EEXIST"],
    [WSL_EXIT_CODES.ENOTEMPTY, "ENOTEMPTY"],
    [WSL_EXIT_CODES.EACCES, "EACCES"],
  ];
  for (const [exitCode, code] of cases) {
    const error = toWslFailure(result({ exitCode, stderr: "msg\n" }), { prefix: PREFIX });
    assert.equal(error.code, code);
    assert.equal(error.message, `${code}: msg`);
  }

  const shape = toWslFailure(result({ exitCode: WSL_EXIT_CODES.COPY_SHAPE, stderr: "ERR_FS_CP_DIR_TO_NON_DIR: no" }), { prefix: PREFIX });
  assert.equal(shape.code, "ERR_FS_CP_DIR_TO_NON_DIR");
  assert.equal(shape.message, "ERR_FS_CP_DIR_TO_NON_DIR: no");
  assert.equal(toWslFailure(result({ exitCode: WSL_EXIT_CODES.COPY_SHAPE, stderr: "odd" }), { prefix: PREFIX }).code, "ERR_FS_CP_EINVAL");
});

test("toWslFailure: refused and missing tools are final, other failures retryable", () => {
  for (const exitCode of [WSL_EXIT_CODES.REFUSED, WSL_EXIT_CODES.MISSING_TOOL]) {
    const error = toWslFailure(result({ exitCode, stderr: "nope" }), { prefix: PREFIX });
    assert.equal(error.message, `${PREFIX} nope`);
    assert.equal(isNotRetryable(error), true);
  }

  const inputError = new Error("network down");
  assert.equal(toWslFailure(result({ exitCode: null, inputError }), { prefix: PREFIX }), inputError);

  const generic = toWslFailure(result({ exitCode: 1, stderr: "" }), { prefix: PREFIX, distro: "Ubuntu" });
  assert.equal(generic.message, `${PREFIX} WSL command failed (WSL distro "Ubuntu"): exit code 1`);
  assert.equal(isNotRetryable(generic), false);
});

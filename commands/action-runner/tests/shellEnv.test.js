"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { buildProcessEnv } = require("../handlers/shellEnv");

test("buildProcessEnv returns undefined when the step has no env", () => {
  assert.equal(buildProcessEnv({ command: "echo ok" }), undefined);
});

test("buildProcessEnv merges step env over the base env as strings", () => {
  const processEnv = buildProcessEnv(
    { env: { NEW_VAR: 7, SHARED: "step" } },
    { SHARED: "base", KEEP: "yes" },
    "linux"
  );

  assert.deepEqual(processEnv, { SHARED: "step", KEEP: "yes", NEW_VAR: "7" });
});

test("buildProcessEnv forwards env keys to WSLENV without duplicates", () => {
  const processEnv = buildProcessEnv(
    { env: { TOKEN: "a", EMAIL: "b" }, forwardEnvToWsl: true },
    { WSLENV: "EXISTING/p:TOKEN/u" },
    "linux"
  );

  assert.equal(processEnv.WSLENV, "EXISTING/p:TOKEN/u:EMAIL/u");
});

test("buildProcessEnv creates WSLENV when none exists", () => {
  const processEnv = buildProcessEnv({ env: { TOKEN: "a" }, forwardEnvToWsl: true }, {}, "linux");

  assert.equal(processEnv.WSLENV, "TOKEN/u");
});

test("buildProcessEnv leaves WSLENV untouched when forwardEnvToWsl is not set", () => {
  const processEnv = buildProcessEnv({ env: { TOKEN: "a" } }, { WSLENV: "OTHER/u" }, "linux");

  assert.equal(processEnv.WSLENV, "OTHER/u");
});

test("buildProcessEnv on win32 overrides an existing key with different casing", () => {
  const processEnv = buildProcessEnv({ env: { PATH: "C:\\step" } }, { Path: "C:\\base" }, "win32");

  assert.deepEqual(processEnv, { Path: "C:\\step" });
});

test("buildProcessEnv on linux keeps keys that differ only in casing", () => {
  const processEnv = buildProcessEnv({ env: { PATH: "/step" } }, { Path: "/base" }, "linux");

  assert.deepEqual(processEnv, { Path: "/base", PATH: "/step" });
});

test("buildProcessEnv on win32 merges into an existing WSLENV with different casing", () => {
  const processEnv = buildProcessEnv(
    { env: { TOKEN: "a" }, forwardEnvToWsl: true },
    { WslEnv: "OTHER/u" },
    "win32"
  );

  assert.deepEqual(processEnv, { WslEnv: "OTHER/u:TOKEN/u", TOKEN: "a" });
});

test("buildProcessEnv passes objects as JSON and null or undefined as empty strings", () => {
  const processEnv = buildProcessEnv(
    { env: { PAYLOAD: { id: 1 }, LIST: ["a"], EMPTY: null, MISSING: undefined } },
    {},
    "linux"
  );

  assert.deepEqual(processEnv, { PAYLOAD: '{"id":1}', LIST: '["a"]', EMPTY: "", MISSING: "" });
});

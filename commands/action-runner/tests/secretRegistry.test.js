"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  registerSecret,
  redactSecrets,
  clearSecrets,
  REDACTED_PLACEHOLDER,
  registerSecretValue,
  initSecretEnv,
  enterSecretEnvScope,
  shouldMaskEnv,
} = require("../secretRegistry");

test.afterEach(() => {
  clearSecrets();
});

test("redactSecrets masks every occurrence of a registered secret", () => {
  registerSecret("hunter2-token");

  assert.equal(
    redactSecrets("key=hunter2-token and again hunter2-token"),
    `key=${REDACTED_PLACEHOLDER} and again ${REDACTED_PLACEHOLDER}`
  );
});

test("registerSecret ignores values shorter than the minimum length", () => {
  registerSecret("abc");

  assert.equal(redactSecrets("abc abc"), "abc abc");
});

test("registerSecret ignores undefined, null, and objects", () => {
  registerSecret(undefined);
  registerSecret(null);
  registerSecret({ secret: "value-long" });

  assert.equal(redactSecrets("value-long"), "value-long");
});

test("redactSecrets masks the longest secret first when values overlap", () => {
  registerSecret("abcd");
  registerSecret("abcdefgh");

  assert.equal(redactSecrets("abcdefgh"), REDACTED_PLACEHOLDER);
});

test("redactSecrets treats regex special characters literally", () => {
  registerSecret("a.b*c+(d)");

  assert.equal(redactSecrets("x a.b*c+(d) y aXbbc"), `x ${REDACTED_PLACEHOLDER} y aXbbc`);
});

test("redactSecrets returns non-string input unchanged", () => {
  registerSecret("some-secret");
  const objectInput = { value: "some-secret" };

  assert.equal(redactSecrets(objectInput), objectInput);
  assert.equal(redactSecrets(42), 42);
});

test("clearSecrets removes every registered secret", () => {
  registerSecret("temporary-secret");
  clearSecrets();

  assert.equal(redactSecrets("temporary-secret"), "temporary-secret");
});

test("registerSecret masks long values", () => {
  const longValue = "x".repeat(5000);
  registerSecret(longValue);

  assert.equal(redactSecrets(`a ${longValue} b`), `a ${REDACTED_PLACEHOLDER} b`);
});

test("registerSecret also masks each line of a multi-line secret", () => {
  registerSecret("-----BEGIN KEY-----\r\nline-one-secret\nline-two-secret\n-----END KEY-----");

  assert.equal(redactSecrets("got line-two-secret"), `got ${REDACTED_PLACEHOLDER}`);
});

test("registerSecret masks the JSON-escaped form of a secret", () => {
  const password = 'pa"ss\\word';
  registerSecret(password);

  assert.equal(
    redactSecrets(`body: ${JSON.stringify({ password })}`),
    `body: {"password":"${REDACTED_PLACEHOLDER}"}`
  );
});

test("registerSecretValue registers nested strings but skips numbers and booleans", () => {
  registerSecretValue({ token: "nested-token", list: ["array-secret", 123456], flag: true });

  assert.equal(
    redactSecrets("nested-token array-secret 123456 true"),
    `${REDACTED_PLACEHOLDER} ${REDACTED_PLACEHOLDER} 123456 true`
  );
});

test("registerSecretValue registers a plain string body", () => {
  registerSecretValue("plain-body-secret");

  assert.equal(redactSecrets("plain-body-secret"), REDACTED_PLACEHOLDER);
});

test("shouldMaskEnv masks every env name when no secretEnv list is set", () => {
  initSecretEnv(undefined);

  assert.equal(shouldMaskEnv("ANYTHING"), true);
});

test("shouldMaskEnv masks only listed env names when a secretEnv list is set", () => {
  initSecretEnv(["JIRA_TOKEN"]);

  assert.equal(shouldMaskEnv("JIRA_TOKEN"), true);
  assert.equal(shouldMaskEnv("USERPROFILE"), false);
});

test("initSecretEnv trims env names", () => {
  initSecretEnv([" JIRA_TOKEN "]);

  assert.equal(shouldMaskEnv("JIRA_TOKEN"), true);
});

test("enterSecretEnvScope adds child names to the parent list and restores it", () => {
  initSecretEnv(["PARENT_TOKEN"]);
  const restore = enterSecretEnvScope([" CHILD_TOKEN "]);

  assert.equal(shouldMaskEnv("PARENT_TOKEN"), true);
  assert.equal(shouldMaskEnv("CHILD_TOKEN"), true);
  assert.equal(shouldMaskEnv("OTHER"), false);

  restore();
  assert.equal(shouldMaskEnv("CHILD_TOKEN"), false);
  assert.equal(shouldMaskEnv("PARENT_TOKEN"), true);
});

test("enterSecretEnvScope masks every env value for a child without secretEnv", () => {
  initSecretEnv(["PARENT_TOKEN"]);
  const restore = enterSecretEnvScope(undefined);

  assert.equal(shouldMaskEnv("CHILD_ONLY_TOKEN"), true);

  restore();
  assert.equal(shouldMaskEnv("CHILD_ONLY_TOKEN"), false);
});

test("enterSecretEnvScope cannot weaken mask-all mode", () => {
  initSecretEnv(undefined);
  const restore = enterSecretEnvScope(["CHILD_TOKEN"]);

  assert.equal(shouldMaskEnv("OTHER"), true);

  restore();
  assert.equal(shouldMaskEnv("OTHER"), true);
});

test("clearSecrets resets the secretEnv list to mask-all", () => {
  initSecretEnv(["ONLY_THIS"]);
  clearSecrets();

  assert.equal(shouldMaskEnv("OTHER"), true);
});

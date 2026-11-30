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
  extendSecretEnv,
  shouldMaskEnv,
  MAX_SECRET_LENGTH,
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

test("registerSecret ignores values longer than the maximum length", () => {
  const longValue = "x".repeat(MAX_SECRET_LENGTH + 1);
  registerSecret(longValue);

  assert.equal(redactSecrets(longValue), longValue);
});

test("registerSecretValue registers nested strings and numbers", () => {
  registerSecretValue({ token: "nested-token", list: ["array-secret", 123456], flag: true });

  assert.equal(
    redactSecrets("nested-token array-secret 123456 true"),
    `${REDACTED_PLACEHOLDER} ${REDACTED_PLACEHOLDER} ${REDACTED_PLACEHOLDER} true`
  );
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

test("extendSecretEnv adds child action names to the parent list", () => {
  initSecretEnv(["PARENT_TOKEN"]);
  extendSecretEnv(["CHILD_TOKEN"]);

  assert.equal(shouldMaskEnv("PARENT_TOKEN"), true);
  assert.equal(shouldMaskEnv("CHILD_TOKEN"), true);
  assert.equal(shouldMaskEnv("OTHER"), false);
});

test("extendSecretEnv cannot weaken mask-all mode", () => {
  initSecretEnv(undefined);
  extendSecretEnv(["CHILD_TOKEN"]);

  assert.equal(shouldMaskEnv("OTHER"), true);
});

test("clearSecrets resets the secretEnv list to mask-all", () => {
  initSecretEnv(["ONLY_THIS"]);
  clearSecrets();

  assert.equal(shouldMaskEnv("OTHER"), true);
});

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
  normalizeEnvName,
  registerEnvSecret,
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

test("registerSecret masks each line of a multi-line secret split by a bare carriage return", () => {
  registerSecret("progress-one-secret\rprogress-two-secret");

  assert.equal(redactSecrets("got progress-two-secret"), `got ${REDACTED_PLACEHOLDER}`);
  assert.equal(redactSecrets("got progress-one-secret"), `got ${REDACTED_PLACEHOLDER}`);
});

test("registerSecret masks the JSON-escaped form of a secret", () => {
  const password = 'pa"ss\\word';
  registerSecret(password);

  assert.equal(
    redactSecrets(`body: ${JSON.stringify({ password })}`),
    `body: {"password":"${REDACTED_PLACEHOLDER}"}`
  );
});

test("registerSecretValue registers nested strings and numbers of 8+ characters, skips booleans", () => {
  registerSecretValue({
    token: "nested-token",
    list: ["array-secret", 1234567890],
    flag: true,
  });

  assert.equal(
    redactSecrets("nested-token array-secret 1234567890 true"),
    `${REDACTED_PLACEHOLDER} ${REDACTED_PLACEHOLDER} ${REDACTED_PLACEHOLDER} true`
  );
});

test("registerSecretValue does not mask short nested values", () => {
  registerSecretValue({ status: "active", expires_in: 3600, nested: { code: "abc1234" } });

  assert.equal(
    redactSecrets("status active waited 3600ms code abc1234"),
    "status active waited 3600ms code abc1234"
  );
});

test("registerSecretValue masks a short top-level string as an explicit secret", () => {
  registerSecretValue("pin1");

  assert.equal(redactSecrets("pin=pin1"), `pin=${REDACTED_PLACEHOLDER}`);
});

test("registerEnvSecret uses 8+ characters under the mask-all default", () => {
  initSecretEnv(undefined);
  registerEnvSecret("STAGE", "prod");
  registerEnvSecret("TOKEN", "long-env-token");

  assert.equal(redactSecrets("production long-env-token"), `production ${REDACTED_PLACEHOLDER}`);
});

test("registerEnvSecret uses 4+ characters for names listed in secretEnv", () => {
  initSecretEnv(["PIN"]);
  registerEnvSecret("PIN", "4821");
  registerEnvSecret("OTHER", "unlisted-value");

  assert.equal(redactSecrets("pin 4821 unlisted-value"), `pin ${REDACTED_PLACEHOLDER} unlisted-value`);
});

test("registerSecretValue registers a top-level number", () => {
  registerSecretValue(834512);

  assert.equal(redactSecrets("otp=834512"), `otp=${REDACTED_PLACEHOLDER}`);
});

test("registerSecret masks the URL-encoded forms of a secret", () => {
  registerSecret("ab+cd/ef==");
  registerSecret("two words here");

  const url = new URL("https://api.x/");
  url.searchParams.set("token", "ab+cd/ef==");
  url.searchParams.set("name", "two words here");

  assert.equal(
    redactSecrets(url.toString()),
    `https://api.x/?token=${REDACTED_PLACEHOLDER}&name=${REDACTED_PLACEHOLDER}`
  );
  assert.equal(redactSecrets(encodeURIComponent("two words here")), REDACTED_PLACEHOLDER);
});

test("registerSecret does not mask short lines of a multi-line secret", () => {
  registerSecret('{\n  "enabled": true,\n  "token": "long-secret-token"\n}');

  assert.equal(redactSecrets("enabled: true, value: null"), "enabled: true, value: null");
  assert.equal(redactSecrets('"token": "long-secret-token"'), REDACTED_PLACEHOLDER);
});

test("normalizeEnvName lower-cases names only on win32", () => {
  assert.equal(normalizeEnvName(" JIRA_TOKEN ", "win32"), "jira_token");
  assert.equal(normalizeEnvName(" JIRA_TOKEN ", "linux"), "JIRA_TOKEN");
});

test("shouldMaskEnv matches env names case-insensitively on win32", { skip: process.platform !== "win32" }, () => {
  initSecretEnv(["JIRA_TOKEN"]);

  assert.equal(shouldMaskEnv("jira_token"), true);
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

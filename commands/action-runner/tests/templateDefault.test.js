"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  splitTemplateExpression,
  parseWholeTemplate,
  parseDefaultLiteral,
  findInvalidTemplateDefault,
} = require("../templateDefault");

test("splitTemplateExpression returns the trimmed path when there is no default", () => {
  assert.deepEqual(splitTemplateExpression(" ticket.key "), {
    path: "ticket.key",
    hasDefault: false,
    defaultSource: "",
  });
});

test("splitTemplateExpression splits on the first ?? with or without spaces", () => {
  assert.deepEqual(splitTemplateExpression("name ?? 'guest'"), {
    path: "name",
    hasDefault: true,
    defaultSource: "'guest'",
  });
  assert.deepEqual(splitTemplateExpression("name??'a ?? b'"), {
    path: "name",
    hasDefault: true,
    defaultSource: "'a ?? b'",
  });
});

test("parseDefaultLiteral accepts quoted strings, numbers, booleans and []", () => {
  assert.deepEqual(parseDefaultLiteral("'guest user'"), { valid: true, value: "guest user" });
  assert.deepEqual(parseDefaultLiteral('"guest"'), { valid: true, value: "guest" });
  assert.deepEqual(parseDefaultLiteral("''"), { valid: true, value: "" });
  assert.deepEqual(parseDefaultLiteral(`"it's"`), { valid: true, value: "it's" });
  assert.deepEqual(parseDefaultLiteral("3"), { valid: true, value: 3 });
  assert.deepEqual(parseDefaultLiteral("-1.5"), { valid: true, value: -1.5 });
  assert.deepEqual(parseDefaultLiteral("true"), { valid: true, value: true });
  assert.deepEqual(parseDefaultLiteral("false"), { valid: true, value: false });
  assert.deepEqual(parseDefaultLiteral("[]"), { valid: true, value: [] });
});

test("parseDefaultLiteral returns a new array for each [] default", () => {
  assert.notEqual(parseDefaultLiteral("[]").value, parseDefaultLiteral("[]").value);
});

test("parseDefaultLiteral rejects anything that is not a single literal", () => {
  ["", "guest", "null", "undefined", "context.other", "'open", "'a'b'", "[1]", "1e3", "TRUE"].forEach(
    (source) => {
      assert.equal(parseDefaultLiteral(source).valid, false, `expected "${source}" to be invalid`);
    }
  );
});

test("findInvalidTemplateDefault finds a bad default deep in objects and arrays", () => {
  const value = {
    headers: { "X-User": "{{context.user ?? 'guest'}}" },
    params: ["ok", "id={{context.id ?? missing}}"],
  };

  assert.equal(
    findInvalidTemplateDefault(value),
    'invalid default in "{{context.id ?? missing}}": use a quoted string, a number, true, false or []'
  );
});

test("findInvalidTemplateDefault returns null for valid defaults and plain templates", () => {
  const value = [
    "{{context.user ?? 'guest'}}",
    "{{env.PORT ?? 8080}}",
    "{{context.list ?? []}}",
    "{{context.plain}}",
    42,
    null,
  ];

  assert.equal(findInvalidTemplateDefault(value), null);
});

test("findInvalidTemplateDefault reports a default without a path", () => {
  assert.equal(
    findInvalidTemplateDefault("echo {{context. ?? 'x'}}"),
    "missing path before ?? in \"{{context. ?? 'x'}}\""
  );
});

test("parseWholeTemplate parses a value that is exactly one template", () => {
  assert.deepEqual(parseWholeTemplate(" {{context.items ?? []}} "), {
    scope: "context",
    path: "items",
    hasDefault: true,
    defaultSource: "[]",
  });
  assert.deepEqual(parseWholeTemplate("{{env.LIST}}"), {
    scope: "env",
    path: "LIST",
    hasDefault: false,
    defaultSource: "",
  });
});

test("parseWholeTemplate returns null for mixed strings and non-strings", () => {
  assert.equal(parseWholeTemplate("ids: {{context.items}}"), null);
  assert.equal(parseWholeTemplate("{{context.a}}{{context.b}}"), null);
  assert.equal(parseWholeTemplate(["a"]), null);
  assert.equal(parseWholeTemplate(undefined), null);
});

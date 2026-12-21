"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createLineSplitter } = require("../handlers/shellLineSplitter");
const { registerSecret, redactSecrets, clearSecrets } = require("../secretRegistry");

function collect(options) {
  const lines = [];
  const splitter = createLineSplitter((line) => lines.push(line), options);
  return { lines, splitter };
}

test("line splitter splits LF and CRLF lines and drops the line ending", () => {
  const { lines, splitter } = collect();
  splitter.push("one\ntwo\r\nthree\n");
  assert.deepStrictEqual(lines, ["one", "two", "three"]);
});

test("line splitter joins a line split across chunks", () => {
  const { lines, splitter } = collect();
  splitter.push("tok");
  splitter.push("en-va");
  assert.deepStrictEqual(lines, []);
  splitter.push("lue\r");
  splitter.push("\nnext\n");
  assert.deepStrictEqual(lines, ["token-value", "next"]);
});

test("line splitter skips empty lines", () => {
  const { lines, splitter } = collect();
  splitter.push("\n\r\na\n\n");
  assert.deepStrictEqual(lines, ["a"]);
});

test("line splitter flush passes on the unfinished last line once", () => {
  const { lines, splitter } = collect();
  splitter.push("done\npartial");
  splitter.flush();
  splitter.flush();
  assert.deepStrictEqual(lines, ["done", "partial"]);
});

test("line splitter passes on text that reaches the length limit without a line break", () => {
  const { lines, splitter } = collect({ maxLineLength: 4 });
  splitter.push("abcdefghij");
  assert.deepStrictEqual(lines, ["abcd", "efgh"]);
  splitter.push("\nxy\n");
  assert.deepStrictEqual(lines, ["abcd", "efgh", "ij", "xy"]);
});

test("line splitter does not cut a surrogate pair in two", () => {
  const { lines, splitter } = collect({ maxLineLength: 4 });
  splitter.push("abc\u{1F600}def");
  splitter.flush();
  assert.deepStrictEqual(lines, ["abc", "\u{1F600}de", "f"]);
});

test("line splitter treats a bare carriage return as a line break (progress updates)", () => {
  const { lines, splitter } = collect();
  splitter.push("\r10%\r20%\r");
  assert.deepStrictEqual(lines, ["10%", "20%"]);
  splitter.push("30%\r\ndone\n");
  assert.deepStrictEqual(lines, ["10%", "20%", "30%", "done"]);
});

test("line splitter does not count a CRLF split across chunks as two line breaks", () => {
  const { lines, splitter } = collect();
  splitter.push("one\r");
  assert.deepStrictEqual(lines, ["one"]);
  splitter.push("\ntwo\r");
  splitter.push("\n");
  splitter.push("\nthree");
  splitter.flush();
  assert.deepStrictEqual(lines, ["one", "two", "three"]);
});

test("line splitter never cuts a registered secret in two", () => {
  registerSecret("SECRETVALUE");
  try {
    const { lines, splitter } = collect({ maxLineLength: 8 });
    splitter.push("abcdeSECRETVALUExyz");
    splitter.flush();
    assert.equal(lines.join(""), "abcdeSECRETVALUExyz");
    assert.ok(lines.some((line) => line.includes("SECRETVALUE")), "the secret must stay in one piece");
    assert.ok(lines.every((line) => !/SECRETVALU|ECRETVALUE/.test(redactSecrets(line))));
  } finally {
    clearSecrets();
  }
});

test("line splitter keeps overlapping secrets across a cut whole, so both stay masked", () => {
  const first = "X".repeat(12);
  const second = "X".repeat(6) + "Y".repeat(16);
  registerSecret(first);
  registerSecret(second);
  try {
    const { lines, splitter } = collect({ maxLineLength: 10 });
    splitter.push("X".repeat(6) + second + "Z".repeat(40));
    splitter.flush();
    assert.equal(lines.join(""), "X".repeat(6) + second + "Z".repeat(40));
    assert.ok(lines.every((line) => !/Y/.test(redactSecrets(line))));
  } finally {
    clearSecrets();
  }
});

test("line splitter holds a long line whole while a secret longer than maxSecretLength is registered", () => {
  const longSecret = "S".repeat(30);
  registerSecret(longSecret);
  try {
    const { lines, splitter } = collect({ maxLineLength: 8, maxSecretLength: 20 });
    splitter.push(`abcdefghijkl${longSecret.slice(0, 10)}`);
    assert.deepStrictEqual(lines, []);
    splitter.push(`${longSecret.slice(10)}xyz`);
    assert.deepStrictEqual(lines, []);
    splitter.push("\nnext\n");
    assert.deepStrictEqual(lines, [`abcdefghijkl${longSecret}xyz`, "next"]);
    assert.ok(!redactSecrets(lines[0]).includes("S"));
  } finally {
    clearSecrets();
  }
});

test("line splitter emits many lines from one chunk in order", () => {
  const { lines, splitter } = collect();
  const expected = Array.from({ length: 500 }, (_, lineIndex) => `line ${lineIndex}`);
  splitter.push(`${expected.join("\n")}\n`);
  assert.deepStrictEqual(lines, expected);
});

test("line splitter waits until a secret that may start before the cut is fully buffered", () => {
  registerSecret("SECRETVALUE");
  try {
    const { lines, splitter } = collect({ maxLineLength: 8 });
    splitter.push("abcdeSECR");
    assert.deepStrictEqual(lines, []);
    splitter.push("ETVALUE-and-more-text");
    splitter.flush();
    assert.equal(lines[0], "abcde");
    assert.ok(lines.some((line) => line.startsWith("SECRETVALUE")));
  } finally {
    clearSecrets();
  }
});

test("line splitter holds a line built from many chunks and emits it once whole", () => {
  registerSecret("S".repeat(30));
  try {
    const { lines, splitter } = collect({ maxLineLength: 8, maxSecretLength: 20 });
    const chunks = Array.from({ length: 2000 }, (_, chunkIndex) => `c${chunkIndex};`);
    for (const chunk of chunks) {
      splitter.push(chunk);
    }
    assert.deepStrictEqual(lines, []);
    splitter.push("end\nnext");
    assert.deepStrictEqual(lines, [`${chunks.join("")}end`]);
    splitter.flush();
    assert.deepStrictEqual(lines, [`${chunks.join("")}end`, "next"]);
  } finally {
    clearSecrets();
  }
});

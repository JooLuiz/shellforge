"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { findSafeCut } = require("../secretSafeCut");
const { registerSecret, getRegisteredSecrets, clearSecrets } = require("../secretRegistry");

test("findSafeCut keeps the index when there are no secrets", () => {
  assert.equal(findSafeCut("abcdefgh", 4, []), 4);
});

test("findSafeCut keeps the index when no secret crosses it", () => {
  assert.equal(findSafeCut("abcdTOKEN", 4, ["TOKEN"]), 4);
  assert.equal(findSafeCut("TOKENabcd", 5, ["TOKEN"]), 5);
});

test("findSafeCut moves back to the start of a secret that crosses the index", () => {
  assert.equal(findSafeCut("abcTOKENxyz", 5, ["TOKEN"]), 3);
});

test("findSafeCut moves back past overlapping secrets to the earliest start", () => {
  // "KEY-ONE" crosses 6; moving to its start (4) puts the cut inside "ab-KEY" (starts at 2).
  assert.equal(findSafeCut("xxab-KEY-ONEyy", 6, ["KEY-ONE", "ab-K"]), 2);
});

test("findSafeCut keeps a secret that starts at 0 whole by cutting at its end", () => {
  assert.equal(findSafeCut("LONGSECRETVALUE-and-enough-rest", 4, ["LONGSECRETVALUE"]), 15);
});

test("findSafeCut waits when too little text follows a forward cut", () => {
  assert.equal(findSafeCut("LONGSECRETVALUE-rest", 4, ["LONGSECRETVALUE"]), -1);
});

test("findSafeCut moves forward past every secret overlapping a secret that starts at 0", () => {
  const first = "X".repeat(12);
  const second = "X".repeat(6) + "Y".repeat(16);
  const secrets = [second, first];
  const text = "X".repeat(6) + second + "Z".repeat(30);

  const cut = findSafeCut(text, 10, secrets);
  assert.equal(cut, 28);

  registerSecret(first);
  registerSecret(second);
  try {
    const { redactSecrets } = require("../secretRegistry");
    const firstPiece = redactSecrets(text.slice(0, cut));
    const secondPiece = redactSecrets(text.slice(cut));
    assert.doesNotMatch(firstPiece + secondPiece, /Y/);
  } finally {
    clearSecrets();
  }
});

test("findSafeCut waits when the overlapping secrets end too close to the end of the text", () => {
  const first = "X".repeat(12);
  const second = "X".repeat(6) + "Y".repeat(16);
  const text = "X".repeat(6) + second + "YYYY";
  assert.equal(findSafeCut(text, 10, [second, first]), -1);
});

test("findSafeCut does not cut between the two halves of a surrogate pair", () => {
  const text = "ab\u{1F600}cd";
  assert.equal(findSafeCut(text, 3, []), 2);
  assert.equal(findSafeCut(text, 4, []), 4);
});

test("findSafeCut keeps a surrogate pair whole after moving back to a secret's start", () => {
  // The secret starts with the low half of a pair, so its start would split the pair.
  const secret = "\uDE00SECRETX";
  const text = `abc\uD83D${secret}${"z".repeat(20)}`;
  assert.equal(findSafeCut(text, 7, [secret]), 3);
});

test("findSafeCut keeps a surrogate pair whole after moving forward past a secret", () => {
  // The secret ends with the high half of a pair, so its end would split the pair.
  const secret = "SECRETX\uD83D";
  const text = `${secret}\uDE00${"z".repeat(20)}`;
  assert.equal(findSafeCut(text, 3, [secret]), 9);
});

test("findSafeCut protects the JSON-escaped form of a registered secret", () => {
  registerSecret('pa"ss-word');
  try {
    const text = 'x {"token":"pa\\"ss-word"} y';
    const start = text.indexOf('pa\\"ss');
    assert.equal(findSafeCut(text, start + 4, getRegisteredSecrets()), start);
  } finally {
    clearSecrets();
  }
});

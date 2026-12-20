"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { findNextLink } = require("../handlers/apiLinkHeader");

const CURRENT = "https://api.example.test/items?page=1";

test("findNextLink returns null for whitespace-only or non-string headers", () => {
  assert.equal(findNextLink("   \t ", CURRENT), null);
  assert.equal(findNextLink(undefined, CURRENT), null);
  assert.equal(findNextLink(42, CURRENT), null);
  assert.equal(findNextLink(["<https://x.test/2>; rel=next"], CURRENT), null);
});

test("findNextLink skips link-values without a rel param", () => {
  assert.equal(findNextLink("<https://x.test/1>", CURRENT), null);
  assert.equal(findNextLink('<https://x.test/1>; title="next"', CURRENT), null);
  assert.equal(findNextLink('<https://x.test/1>; title="t", <https://x.test/2>; rel="next"', CURRENT), "https://x.test/2");
});

test("findNextLink ignores an empty rel value", () => {
  assert.equal(findNextLink('<https://x.test/1>; rel=""', CURRENT), null);
});

test("findNextLink returns null when the next link is not a valid URL", () => {
  assert.equal(findNextLink('<http://[bad-host>; rel="next"', CURRENT), null);
});

test("findNextLink stops at the first invalid next link instead of trying later ones", () => {
  const header = '<http://[bad-host>; rel="next", <https://x.test/2>; rel="next"';
  assert.equal(findNextLink(header, CURRENT), null);
});

test("findNextLink returns null when the current URL is not a valid base", () => {
  assert.equal(findNextLink('</page/2>; rel="next"', "not a url"), null);
  // URL() rejects an invalid base even for an absolute input.
  assert.equal(findNextLink('<https://x.test/2>; rel="next"', "not a url"), null);
});

test("findNextLink trims whitespace inside the angle brackets", () => {
  assert.equal(findNextLink('<  https://x.test/2  >; rel="next"', CURRENT), "https://x.test/2");
});

test("findNextLink allows spaces around the rel equals sign and mixed-case values", () => {
  assert.equal(findNextLink('<https://x.test/2> ;  rel = "NEXT"', CURRENT), "https://x.test/2");
  assert.equal(findNextLink("<https://x.test/3>; rel = next; title=x", CURRENT), "https://x.test/3");
});

test("findNextLink returns an empty-reference next link as the current URL", () => {
  assert.equal(findNextLink('<>; rel="next"', CURRENT), CURRENT);
});

test("findNextLink resolves a query-only reference against the current path", () => {
  assert.equal(findNextLink('<?page=2>; rel="next"', CURRENT), "https://api.example.test/items?page=2");
});

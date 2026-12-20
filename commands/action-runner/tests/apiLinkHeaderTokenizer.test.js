"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { findNextLink } = require("../handlers/apiLinkHeader");

const CURRENT = "https://x.test/";

test("findNextLink ignores rel= text inside another quoted param", () => {
  assert.equal(findNextLink('<https://x.test/p5>; title="jump; rel=next page"; rel="last"', CURRENT), null);
  assert.equal(findNextLink('<https://x.test/p5>; title="a, <b>; rel=next"', CURRENT), null);
});

test("findNextLink keeps params after a < inside a quoted param", () => {
  assert.equal(findNextLink('<https://x.test/p2>; title="a<b"; rel="next"', CURRENT), "https://x.test/p2");
  assert.equal(findNextLink('<https://x.test/p3>; title="<https://x.test/bad>"; rel=next', CURRENT), "https://x.test/p3");
});

test("findNextLink does not split link-values on a quoted comma", () => {
  assert.equal(findNextLink('<https://x.test/p1>; title="a, b"; rel="prev", <https://x.test/p2>; rel="next"', CURRENT), "https://x.test/p2");
  assert.equal(findNextLink('<https://x.test/p1>; title="a, b"; rel="next"', CURRENT), "https://x.test/p1");
});

test("findNextLink accepts next among several space-separated rel values", () => {
  assert.equal(findNextLink('<https://x.test/p2>; rel="last  NEXT"', CURRENT), "https://x.test/p2");
  assert.equal(findNextLink('<https://x.test/p2>; rel="\tprev next "', CURRENT), "https://x.test/p2");
  assert.equal(findNextLink('<https://x.test/p2>; rel="prev last"', CURRENT), null);
});

test("findNextLink only honors the first rel param of a link-value", () => {
  assert.equal(findNextLink('<https://x.test/p2>; rel="prev"; rel="next"', CURRENT), null);
  assert.equal(findNextLink('<https://x.test/p2>; rel=next; rel="prev"', CURRENT), "https://x.test/p2");
  assert.equal(findNextLink('<https://x.test/p2>; rel; rel="next"', CURRENT), null);
});

test("findNextLink handles backslash escapes inside quoted strings", () => {
  assert.equal(findNextLink('<https://x.test/p2>; title="say \\"hi; rel=next\\""; rel="next"', CURRENT), "https://x.test/p2");
  assert.equal(findNextLink('<https://x.test/p2>; title="say \\"hi; rel=next\\""', CURRENT), null);
  assert.equal(findNextLink('<https://x.test/p2>; rel="ne\\xt"', CURRENT), "https://x.test/p2");
});

test("findNextLink does not crash on malformed headers", () => {
  assert.equal(findNextLink('<https://x.test/p2; rel="next"', CURRENT), null);
  assert.equal(findNextLink('<https://x.test/p2>; rel="next', CURRENT), null);
  assert.equal(findNextLink('<https://x.test/p2>; title="open; rel="next"', CURRENT), null);
  assert.equal(findNextLink('<https://x.test/p2>; rel="next\\', CURRENT), null);
  assert.equal(findNextLink('<https://x.test/p1>; rel=next; title="open', CURRENT), "https://x.test/p1");
  assert.equal(findNextLink('<https://x.test/p1>; rel="prev", <https://x.test/p2', CURRENT), null);
  assert.equal(findNextLink(";;,,; rel=next", CURRENT), null);
  assert.equal(findNextLink('<https://x.test/p2>; =next; rel', CURRENT), null);
});

test("findNextLink skips junk between link-values", () => {
  assert.equal(findNextLink('junk <https://x.test/p1> "q, r" x; rel=prev, junk <https://x.test/p2>; rel=next', CURRENT), "https://x.test/p2");
  assert.equal(findNextLink('<https://x.test/p1> stray; rel=next', CURRENT), "https://x.test/p1");
});

test("findNextLink tolerates whitespace variations", () => {
  assert.equal(findNextLink('  <https://x.test/p2>\t;\trel\t=\tnext  ', CURRENT), "https://x.test/p2");
  assert.equal(findNextLink('<https://x.test/p1>;rel="prev",<https://x.test/p2>;rel="next"', CURRENT), "https://x.test/p2");
  assert.equal(findNextLink('<https://x.test/p1> ; rel = prev ,\t<https://x.test/p2> ; rel = "next"', CURRENT), "https://x.test/p2");
});

test("findNextLink resolves a relative next link after quoted params against the current URL", () => {
  assert.equal(findNextLink('</items?page=2>; title="a, b; c"; rel="next"', "https://x.test/items?page=1"), "https://x.test/items?page=2");
});

test("findNextLink treats a top-level < as the start of a new link-value when the comma is missing", () => {
  assert.equal(findNextLink("<https://a.test/1>; rel=prev <https://a.test/2>; rel=next", CURRENT), "https://a.test/2");
  assert.equal(findNextLink("<https://a.test/1>; rel=prev; <https://a.test/2>; rel=next", CURRENT), "https://a.test/2");
  assert.equal(findNextLink('<https://a.test/1>; rel="prev" <https://a.test/2>; rel="next"', CURRENT), "https://a.test/2");
  assert.equal(findNextLink("<https://a.test/1>; rel=next <https://a.test/2>; rel=prev", CURRENT), "https://a.test/1");
});

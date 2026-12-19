"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { findNextLink } = require("../handlers/apiLinkHeader");

const CURRENT = "https://api.github.com/repos/o/r/issues?page=1";

test("findNextLink returns the rel=next URL", () => {
  const header =
    '<https://api.github.com/repos/o/r/issues?page=2>; rel="next", <https://api.github.com/repos/o/r/issues?page=5>; rel="last"';
  assert.equal(findNextLink(header, CURRENT), "https://api.github.com/repos/o/r/issues?page=2");
});

test("findNextLink finds next when it is not the first link", () => {
  const header = '<https://x.test/a?page=1>; rel="prev", <https://x.test/a?page=3>; rel="next"';
  assert.equal(findNextLink(header, CURRENT), "https://x.test/a?page=3");
});

test("findNextLink accepts a rel with several values and unquoted rel", () => {
  assert.equal(findNextLink('<https://x.test/2>; rel="next last"', CURRENT), "https://x.test/2");
  assert.equal(findNextLink("<https://x.test/3>; rel=next", CURRENT), "https://x.test/3");
  assert.equal(findNextLink('<https://x.test/4>; title="t"; REL="Next"', CURRENT), "https://x.test/4");
});

test("findNextLink resolves a relative URL against the current URL", () => {
  assert.equal(findNextLink('</repos/o/r/issues?page=2>; rel="next"', CURRENT), "https://api.github.com/repos/o/r/issues?page=2");
});

test("findNextLink returns null without a next link", () => {
  assert.equal(findNextLink(null, CURRENT), null);
  assert.equal(findNextLink("", CURRENT), null);
  assert.equal(findNextLink('<https://x.test/1>; rel="prev"', CURRENT), null);
  assert.equal(findNextLink('<https://x.test/1>; rel="nextpage"', CURRENT), null);
  assert.equal(findNextLink("garbage", CURRENT), null);
});

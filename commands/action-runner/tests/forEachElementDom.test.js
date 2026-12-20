"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { handleForEachElement } = require("../handlers/browserHandlers/forEachElementHandler");
const {
  createMockResources,
  createFakeElement,
  createFakeDocument,
  createDomPage,
} = require("./forEachElementTestUtils");

const WAIT_STEP = { action: "wait", ms: 0 };

async function runForEach(page, step, logMessages = []) {
  await handleForEachElement(
    createMockResources(page),
    { action: "forEachElement", selector: ".row", steps: [WAIT_STEP], ...step },
    (message) => logMessages.push(message),
    {}
  );
  return logMessages;
}

test("forEachElement excludes entries matching excludeTextPatterns", async () => {
  const page = {
    async evaluate(evaluateFn, ...args) {
      if (args.length === 4) {
        global.document = {
          querySelectorAll: () => [
            {
              setAttribute: () => {},
              textContent: "skip-me",
              querySelector: () => ({ textContent: "skip-me" }),
              style: {},
              closest: () => null,
            },
            {
              setAttribute: () => {},
              textContent: "keep-me",
              querySelector: () => ({ textContent: "keep-me" }),
              style: {},
              closest: () => null,
            },
          ],
        };

        return evaluateFn(...args);
      }

      if (args.length === 2) {
        global.document = {
          querySelectorAll: () => [{ setAttribute: () => {} }],
        };
        return evaluateFn(...args);
      }

      return undefined;
    },
  };
  const resources = createMockResources(page);
  const logMessages = [];

  await handleForEachElement(
    resources,
    {
      action: "forEachElement",
      selector: ".row",
      excludeTextPatterns: ["skip"],
      steps: [{ action: "wait", ms: 1 }],
    },
    (message) => logMessages.push(message),
    {}
  );

  assert.match(logMessages.join("\n"), /Found 1 valid element\(s\) to process/);
});

test("forEachElement clickSelector clicks nested target including svg parent fallback", async () => {
  let clickedTarget = null;
  global.SVGElement = function SVGElement() {};
  const svgTarget = Object.create(global.SVGElement.prototype);
  svgTarget.click = () => {
    clickedTarget = "svg-child";
  };
  svgTarget.parentElement = {
    click: () => {
      clickedTarget = "svg-parent";
    },
  };

  const page = {
    async evaluate(evaluateFn, ...args) {
      if (args.length === 4) {
        return [{ index: 0, text: "entry-1" }];
      }

      if (args.length === 1 && args[0] === ".action-button") {
        global.document = {
          querySelector: () => ({
            querySelector: () => svgTarget,
          }),
        };

        return evaluateFn(args[0]);
      }

      if (args.length === 2) {
        global.document = {
          querySelectorAll: () => [{ setAttribute: () => {} }],
        };
        return evaluateFn(...args);
      }

      return undefined;
    },
  };
  const resources = createMockResources(page);

  await handleForEachElement(
    resources,
    {
      action: "forEachElement",
      selector: ".row",
      clickSelector: ".action-button",
      steps: [{ action: "wait", ms: 1 }],
    },
    () => {},
    {}
  );

  assert.equal(clickedTarget, "svg-parent");
});

test("forEachElement reads text from textContentSelector and trims it; a missing child is empty text", async () => {
  const rows = [
    createFakeElement({ text: "whole row", children: { ".title": { textContent: "  Draft: plan  " } } }),
    createFakeElement({ text: "row two", children: { ".title": { textContent: " Final " } } }),
    createFakeElement({ text: "no title child" }),
  ];
  const page = createDomPage(createFakeDocument(rows));

  const logs = await runForEach(page, { textContentSelector: ".title", excludeTextPatterns: ["Draft"] });

  assert.match(logs.join("\n"), /Found 2 valid element\(s\)/);
  assert.ok(logs.includes('Processing element 1: "Final"'));
  assert.ok(logs.includes('Processing element 2: ""'));
});

test("forEachElement skipIfPositionMatch skips rows already registered at the same position", async () => {
  const registered = { style: { top: "10px", height: "20px" } };
  const scope = { querySelectorAll: () => [registered, { style: { top: "50px", height: "20px" } }] };
  const rows = [
    createFakeElement({ text: "duplicate", style: { top: "10px", height: "20px" }, scope }),
    createFakeElement({ text: "same top, other height", style: { top: "10px", height: "30px" }, scope }),
    createFakeElement({ text: "outside scope", style: { top: "10px", height: "20px" } }),
  ];
  const page = createDomPage(createFakeDocument(rows));

  const logs = await runForEach(page, {
    skipIfPositionMatch: { scopeSelector: ".day", matchSelector: ".entry" },
  });

  assert.match(logs.join("\n"), /Found 2 valid element\(s\)/);
  assert.ok(logs.includes('Processing element 1: "same top, other height"'));
  assert.ok(logs.includes('Processing element 2: "outside scope"'));
  assert.deepEqual(page.calls[0].slice(2), [[], { scopeSelector: ".day", matchSelector: ".entry" }]);
});

test("forEachElement marks the current row during its sub-steps and clears the marker after", async () => {
  const rows = [createFakeElement({ text: "a" }), createFakeElement({ text: "b" })];
  const page = createDomPage(createFakeDocument(rows));
  const markedDuringSubStep = [];
  page.goto = async () => {
    markedDuringSubStep.push(rows.map((row) => row.attributes["data-ar-current"] ?? null));
  };

  await runForEach(page, { steps: [{ action: "navigate", url: "https://example.test" }] });

  assert.deepEqual(markedDuringSubStep, [
    ["true", null],
    [null, "true"],
  ]);
  assert.deepEqual(rows.map((row) => row.attributes), [{}, {}]);
});

test("forEachElement tolerates a row that disappeared before it was marked", async () => {
  const rows = [createFakeElement({ text: "a" })];
  const document = createFakeDocument(rows);
  const page = createDomPage(document);
  const collect = page.evaluate;
  page.evaluate = async (evaluateFn, ...args) => {
    const result = await collect(evaluateFn, ...args);
    if (args.length === 4) {
      rows.length = 0;
    }
    return result;
  };

  const logs = await runForEach(page, { clickSelector: ".edit" });

  assert.ok(logs.includes("Clicked .edit within element 0"));
});

test("forEachElement clickSelector clicks a plain (non-SVG) target inside the current row", async () => {
  const button = createFakeElement({ label: "button" });
  const rows = [createFakeElement({ text: "a", children: { ".edit": button } })];
  const page = createDomPage(createFakeDocument(rows));

  await runForEach(page, { clickSelector: ".edit" });

  assert.equal(button.clicks, 1);
  assert.equal(rows[0].clicks, 0);
});

test("forEachElement clickSelector does nothing when the row has no matching target", async () => {
  const rows = [createFakeElement({ text: "a" })];
  const page = createDomPage(createFakeDocument(rows));

  const logs = await runForEach(page, { clickSelector: ".missing" });

  assert.equal(rows[0].clicks, 0);
  assert.ok(logs.includes("Clicked .missing within element 0"));
});

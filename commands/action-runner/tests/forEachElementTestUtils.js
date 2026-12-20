"use strict";

/** Page whose evaluate returns `validEntries` for the collect call (4 args) and undefined otherwise. */
function createMockPage(validEntries) {
  return {
    async evaluate(_evaluateFn, ...args) {
      if (args.length === 4) {
        return validEntries;
      }

      return undefined;
    },
  };
}

function createMockResources(page) {
  let activePage = page;

  return {
    async getBrowser() {
      return {};
    },
    async getPage() {
      return activePage;
    },
    setPage(nextPage) {
      activePage = nextPage;
    },
  };
}

/** A fake DOM element: text, inline style, an optional scope for closest() and children by selector. */
function createFakeElement({ text = "", style = {}, scope = null, children = {}, label = text } = {}) {
  const element = {
    label,
    textContent: text,
    style,
    attributes: {},
    clicks: 0,
    setAttribute(name, value) {
      element.attributes[name] = value;
    },
    removeAttribute(name) {
      delete element.attributes[name];
    },
    closest: () => scope,
    querySelector: (selector) => children[selector] ?? null,
    click() {
      element.clicks += 1;
    },
  };
  return element;
}

/** A fake document over `rows`; querySelector finds the row marked data-ar-current. */
function createFakeDocument(rows) {
  return {
    querySelectorAll: () => rows,
    querySelector: (selector) =>
      selector === "[data-ar-current='true']"
        ? rows.find((row) => row.attributes["data-ar-current"] === "true") ?? null
        : null,
  };
}

/**
 * Page that runs every evaluate callback against `document` (set as global.document for the call),
 * so the in-browser code really executes. Records the arguments of every call.
 */
function createDomPage(document) {
  const calls = [];
  return {
    calls,
    isClosed: () => false,
    async evaluate(evaluateFn, ...args) {
      calls.push(args);
      const previousDocument = global.document;
      const previousSvg = global.SVGElement;
      global.document = document;
      global.SVGElement = global.SVGElement ?? function SVGElement() {};
      try {
        return evaluateFn(...args);
      } finally {
        global.document = previousDocument;
        global.SVGElement = previousSvg;
      }
    },
  };
}

module.exports = {
  createMockPage,
  createMockResources,
  createFakeElement,
  createFakeDocument,
  createDomPage,
};

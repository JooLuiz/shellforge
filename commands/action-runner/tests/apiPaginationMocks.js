"use strict";

/**
 * Role: Test helpers for apiRequest pagination: fake fetch responses and a fetch mock that serves
 * pages in order and records each request.
 * See also: apiPagination.test.js, apiPaginationLink.test.js, apiPaginationEdgeCases.test.js
 */

function createPageResponse({ status = 200, body = {}, headers = {}, json = true, url = "" }) {
  const headersMap = json ? { "content-type": "application/json", ...headers } : { "content-type": "text/plain", ...headers };

  return {
    url,
    ok: status >= 200 && status < 300,
    status,
    statusText: status >= 200 && status < 300 ? "OK" : "Error",
    headers: {
      get: (name) => {
        const entry = Object.entries(headersMap).find(([key]) => key.toLowerCase() === name.toLowerCase());
        return entry ? entry[1] : null;
      },
      forEach: (callback) => {
        Object.entries(headersMap).forEach(([headerName, headerValue]) => callback(headerValue, headerName));
      },
    },
    json: async () => body,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  };
}

/** Mocks fetch to answer with `pages` in order; returns the list of { url, options } it was called with. */
function mockFetchPages(testContext, pages) {
  const calls = [];
  testContext.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    const page = pages[calls.length - 1];
    if (!page) {
      throw new Error(`unexpected request #${calls.length}: ${url}`);
    }
    // A page's own `url` simulates a redirect; otherwise the response URL is the requested one.
    return createPageResponse({ ...page, url: page.url ?? String(url) });
  });
  return calls;
}

module.exports = {
  createPageResponse,
  mockFetchPages,
};

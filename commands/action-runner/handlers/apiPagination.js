/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as
 * published by the Free Software Foundation, either version 3 of the
 * License, or (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU Affero General Public License for more details.
 */

"use strict";

/**
 * Role: apiRequest "paginate": requests page after page (next token or Link header) and joins the
 * items of every page. Stops on an empty page, stopPath === true, no next page, maxPages
 * (fail or stop) or, with ignoreHttpErrors, the first HTTP error.
 * Not in this file: Sending one request (apiRequestHandler.js), validating "paginate"
 * (apiPaginateValidator.js) and Link header parsing (apiLinkHeader.js).
 * Errors that come out the same on every attempt (maxPages "fail", a next link on another origin,
 * a repeated token or link, a bad token or items list) are marked not retryable, so "retry" does
 * not fetch every page again for nothing.
 * Key dependencies: objectPath.getOwnValueByPath, apiLinkHeader.findNextLink, stepRetry.markNotRetryable.
 * See also: ui/src/renderer/tabs/custom-actions/constants/pagination.ts
 */

const { getOwnValueByPath } = require("../objectPath");
const { findNextLink } = require("./apiLinkHeader");
const { markNotRetryable } = require("../stepRetry");

// Keep in sync with ui/src/renderer/tabs/custom-actions/constants/pagination.ts.
const PAGINATE_TYPES = ["token", "link"];
const PAGINATE_KEYS = ["type", "tokenPath", "tokenParam", "tokenIn", "itemsPath", "stopPath", "maxPages", "onMaxPages"];
const TOKEN_ONLY_KEYS = ["tokenPath", "tokenParam", "tokenIn"];
const TOKEN_IN_VALUES = ["query", "body"];
const ON_MAX_PAGES_VALUES = ["fail", "stop"];
const DEFAULT_PAGINATE_TYPE = "token";
const DEFAULT_TOKEN_IN = "query";
const DEFAULT_ON_MAX_PAGES = "fail";
const DEFAULT_MAX_PAGES = 100;
const MAX_PAGES_LIMIT = 1000;

const ERROR_PREFIX = "[Action Runner] apiRequest paginate:";

function notRetryableError(message) {
  return markNotRetryable(new Error(`${ERROR_PREFIX} ${message}`));
}

function resolvePaginateConfig(paginate) {
  return {
    type: paginate.type ?? DEFAULT_PAGINATE_TYPE,
    tokenPath: paginate.tokenPath,
    tokenParam: paginate.tokenParam,
    tokenIn: paginate.tokenIn ?? DEFAULT_TOKEN_IN,
    itemsPath: paginate.itemsPath,
    stopPath: paginate.stopPath,
    maxPages: paginate.maxPages ?? DEFAULT_MAX_PAGES,
    onMaxPages: paginate.onMaxPages ?? DEFAULT_ON_MAX_PAGES,
  };
}

/** The page's list: the value at itemsPath, or the body itself when itemsPath is not set. */
function readPageItems(body, itemsPath, pageNumber) {
  if (body === null || typeof body !== "object") {
    throw new Error(`${ERROR_PREFIX} page ${pageNumber} response is not JSON`);
  }

  if (!itemsPath) {
    if (!Array.isArray(body)) {
      throw notRetryableError(`page ${pageNumber} response body is not a list (set "itemsPath")`);
    }
    return body;
  }

  const { found, value } = getOwnValueByPath(body, itemsPath);
  if (!found || !Array.isArray(value)) {
    throw notRetryableError(`page ${pageNumber} has no list at itemsPath "${itemsPath}"`);
  }

  return value;
}

function isLastPage(body, stopPath) {
  return Boolean(stopPath) && getOwnValueByPath(body, stopPath).value === true;
}

/** Next request for token mode, or null when the token is missing/empty. `key` feeds the loop guard. */
function findNextTokenRequest(config, page, { firstUrl, firstBody, pageNumber }) {
  const { found, value: token } = getOwnValueByPath(page.body, config.tokenPath);

  if (!found || token === null || token === undefined || token === "") {
    return null;
  }

  if (typeof token !== "string" && typeof token !== "number") {
    throw notRetryableError(`page ${pageNumber} token at "${config.tokenPath}" is not a string or number`);
  }

  if (config.tokenIn === "body") {
    return { url: firstUrl, body: { ...firstBody, [config.tokenParam]: token }, key: String(token) };
  }

  const nextUrl = new URL(firstUrl);
  nextUrl.searchParams.set(config.tokenParam, String(token));
  return { url: nextUrl.toString(), body: firstBody, key: String(token) };
}

/**
 * Next request for link mode, or null when there is no rel="next". A relative link is resolved
 * against the page's final URL (after redirects). The link must stay on one of `allowedOrigins`:
 * the first request's origin and the origin it was redirected to.
 */
function findNextLinkRequest(page, { firstBody, currentUrl, allowedOrigins, pageNumber }) {
  const nextUrl = findNextLink(page.linkHeader, page.url ?? currentUrl);
  if (!nextUrl) {
    return null;
  }

  const nextOrigin = new URL(nextUrl).origin;
  if (!allowedOrigins.has(nextOrigin)) {
    throw notRetryableError(
      `page ${pageNumber} next link points to another origin (${nextOrigin}); ` +
        "only links on the first request's origin (or the origin it was redirected to) are followed"
    );
  }

  return { url: nextUrl, body: firstBody, key: nextUrl };
}

/** The starting token the user already sends (params or body), so a server repeating it is caught at once. */
function findStartingToken(config, firstUrl, firstBody) {
  if (config.tokenIn === "body") {
    const bodyToken = firstBody?.[config.tokenParam];
    return typeof bodyToken === "string" || typeof bodyToken === "number" ? String(bodyToken) : null;
  }

  return new URL(firstUrl).searchParams.get(config.tokenParam);
}

function createSeenKeys(config, firstUrl, firstBody) {
  if (config.type === "link") {
    return new Set([firstUrl]);
  }

  const startingToken = findStartingToken(config, firstUrl, firstBody);
  return new Set(startingToken === null || startingToken === "" ? [] : [startingToken]);
}

/**
 * Runs the pagination loop. `sendPage(url, body, pageNumber)` sends one request and resolves to
 * `{ ok, status, headers, body, linkHeader, url }` (`url`: final URL after redirects); it throws on an HTTP error unless ignoreHttpErrors
 * is set, in which case `ok` is false and the loop stops with stopReason "httpError".
 * `warn(text)` reports a maxPages stop. Resolves to { status, headers, body, items, pageCount, stopReason }.
 */
async function runPaginatedRequest({ step, firstUrl, sendPage, warn }) {
  const config = resolvePaginateConfig(step.paginate);
  const firstBody = step.body;
  const items = [];
  const seenKeys = createSeenKeys(config, firstUrl, firstBody);
  const allowedOrigins = new Set([new URL(firstUrl).origin]);
  let request = { url: firstUrl, body: firstBody };
  let pageNumber = 0;

  for (;;) {
    pageNumber += 1;
    const page = await sendPage(request.url, request.body, pageNumber);
    const finish = (stopReason) => ({
      status: page.status,
      headers: page.headers,
      body: page.body,
      items,
      pageCount: pageNumber,
      stopReason,
    });

    if (pageNumber === 1 && page.url) {
      allowedOrigins.add(new URL(page.url).origin);
    }

    if (!page.ok) {
      return finish("httpError");
    }

    const pageItems = readPageItems(page.body, config.itemsPath, pageNumber);
    pageItems.forEach((item) => items.push(item));

    if (pageItems.length === 0) {
      return finish("emptyPage");
    }

    if (isLastPage(page.body, config.stopPath)) {
      return finish("lastPage");
    }

    const position = { firstUrl, firstBody, currentUrl: request.url, allowedOrigins, pageNumber };
    const nextRequest =
      config.type === "link" ? findNextLinkRequest(page, position) : findNextTokenRequest(config, page, position);

    if (!nextRequest) {
      return finish("noNextPage");
    }

    if (seenKeys.has(nextRequest.key)) {
      throw notRetryableError(`page ${pageNumber} returned a next page that was already requested (stopped to avoid a loop)`);
    }
    seenKeys.add(nextRequest.key);

    if (pageNumber >= config.maxPages) {
      if (config.onMaxPages === "fail") {
        throw notRetryableError(
          `reached maxPages (${config.maxPages}) with more pages available. ` +
            'Raise "maxPages" or set "onMaxPages": "stop" to keep the items collected so far'
        );
      }

      warn(`paginate stopped at maxPages (${config.maxPages}) with more pages available; storing the ${items.length} item(s) collected so far`);
      return finish("maxPages");
    }

    request = nextRequest;
  }
}

module.exports = {
  runPaginatedRequest,
  PAGINATE_TYPES,
  PAGINATE_KEYS,
  TOKEN_ONLY_KEYS,
  TOKEN_IN_VALUES,
  ON_MAX_PAGES_VALUES,
  DEFAULT_MAX_PAGES,
  MAX_PAGES_LIMIT,
};

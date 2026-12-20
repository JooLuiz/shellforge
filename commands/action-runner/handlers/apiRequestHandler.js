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
 * Role: Executes HTTP API requests and stores response data in runtime context.
 * Not in this file: Template interpolation, step orchestration, building the request (apiRequestBuild.js),
 * the "paginate" loop (apiPagination.js) and saving to a file (apiSaveTo.js).
 * Key dependencies: Node.js fetch API and action-runner shared context.
 * See also: action-runner/interpolateContext.js, action-runner/runSteps.js
 */

const { registerSecretValue, registerSecretPaths } = require("../secretRegistry");
const { runPaginatedRequest } = require("./apiPagination");
const {
  METHODS_WITHOUT_BODY,
  appendParamsToUrl,
  buildRequestHeaders,
  buildRequestBody,
} = require("./apiRequestBuild");
const { resolveSaveTarget, saveResponseToFile } = require("./apiSaveTo");

/**
 * secret: true masks every value in the body; a non-empty secretPaths narrows it to those paths.
 * A text body has no paths, so it is masked whole.
 */
function registerResponseSecrets(step, responseBody, logInfo) {
  if (step.secret !== true) {
    return;
  }

  const secretPaths = Array.isArray(step.secretPaths) ? step.secretPaths : [];
  const hasObjectBody = responseBody !== null && typeof responseBody === "object";

  if (secretPaths.length === 0) {
    registerSecretValue(responseBody);
    return;
  }

  if (!hasObjectBody) {
    logInfo("secretPaths ignored: response body is not JSON, masking the whole body");
    registerSecretValue(responseBody);
    return;
  }

  const missingPaths = registerSecretPaths(responseBody, secretPaths);
  if (missingPaths.length > 0) {
    logInfo(`secretPaths not found or not maskable in response body: ${missingPaths.join(", ")}`);
  }
}

// A structured-syntax JSON media type such as application/vnd.api+json or application/hal+json.
const JSON_SUFFIX_MEDIA_TYPE = /^[^;]*\+json\s*(;|$)/i;

/**
 * Parses JSON bodies and returns other bodies as text. `allowJsonSuffix` also parses "+json"
 * media types; only pagination sets it, so a plain request keeps storing those bodies as text.
 */
async function parseResponseBody(response, { allowJsonSuffix = false } = {}) {
  const responseContentType = response.headers.get("content-type") ?? "";
  const isJson =
    responseContentType.includes("application/json") ||
    (allowJsonSuffix && JSON_SUFFIX_MEDIA_TYPE.test(responseContentType));

  if (isJson) {
    return response.json();
  }

  return response.text();
}

function buildPageResult(response, requestUrl, responseBody, saved) {
  return {
    ok: response.ok,
    status: response.status,
    headers: collectResponseHeaders(response),
    body: responseBody,
    linkHeader: response.headers.get("link"),
    url: response.url || requestUrl,
    saved,
  };
}

function collectResponseHeaders(response) {
  const responseHeaders = {};
  response.headers.forEach((headerValue, headerName) => {
    responseHeaders[headerName] = headerValue;
  });
  return responseHeaders;
}

/**
 * Sends one request and returns { ok, status, headers, body, linkHeader, url, saved }; `url` is the
 * final URL after redirects. With `saveTarget`, an OK response is streamed to that file instead of
 * being read (`body` is null and `saved` is { path, bytes }); an error response is read as usual and
 * nothing is written. Response secrets are registered before the HTTP check, so an error body is
 * masked too. Throws on an HTTP error unless ignoreHttpErrors is set.
 */
async function sendRequest(
  step,
  requestUrl,
  body,
  logInfo,
  { pageLabel = "", allowJsonSuffix = false, saveTarget = null } = {}
) {
  const requestMethod = (step.method ?? "GET").toUpperCase();
  const requestHeaders = buildRequestHeaders(step);
  const requestBody = buildRequestBody({ ...step, body }, requestHeaders);

  logInfo(`${requestMethod} ${requestUrl}${pageLabel}`);

  const requestOptions = {
    method: requestMethod,
    headers: requestHeaders,
  };

  if (requestBody !== undefined && !METHODS_WITHOUT_BODY.includes(requestMethod)) {
    requestOptions.body = requestBody;
  }

  if (typeof step.timeout === "number" && step.timeout > 0) {
    requestOptions.signal = AbortSignal.timeout(step.timeout);
  }

  const response = await fetch(requestUrl, requestOptions);

  if (saveTarget && response.ok) {
    const saved = await saveResponseToFile(response, saveTarget, { timeoutMs: step.timeout });
    logInfo(`Saved ${saved.bytes} bytes to ${saved.path}`);
    return buildPageResult(response, requestUrl, null, saved);
  }

  const responseBody = await parseResponseBody(response, { allowJsonSuffix });

  registerResponseSecrets(step, responseBody, logInfo);

  if (!response.ok && step.ignoreHttpErrors !== true) {
    const serializedResponseBody =
      typeof responseBody === "string" ? responseBody : JSON.stringify(responseBody);

    throw new Error(
      `[Action Runner] API request failed with status ${response.status} (${response.statusText}). Response: ${serializedResponseBody}`
    );
  }

  return buildPageResult(response, requestUrl, responseBody, null);
}

function createWarn(resources, logInfo) {
  return (text) => {
    if (typeof resources?.logMessage === "function") {
      resources.logMessage("warn", resources.actionName, text);
      return;
    }
    logInfo(`[warn] ${text}`);
  };
}

/** With a save option, `body` is null after a save and the error body when nothing was saved. */
function buildStoredValue(page, saveTarget) {
  const storedValue = { status: page.status, headers: page.headers, body: page.body };

  if (!saveTarget) {
    return storedValue;
  }

  return { ...storedValue, path: saveTarget.path, bytes: page.saved?.bytes ?? 0, saved: page.saved !== null };
}

async function handleApiRequest(resources, step, logInfo, runtimeContext) {
  // Resolved before the request, so a bad file name fails without a network call.
  const saveTarget = resolveSaveTarget(step);
  const requestUrl = appendParamsToUrl(step.url, step.params);
  let storedValue;

  if (step.paginate) {
    const result = await runPaginatedRequest({
      step,
      firstUrl: requestUrl,
      sendPage: (pageUrl, pageBody, pageNumber) =>
        sendRequest(step, pageUrl, pageBody, logInfo, { pageLabel: ` (page ${pageNumber})`, allowJsonSuffix: true }),
      warn: createWarn(resources, logInfo),
    });

    logInfo(`Collected ${result.items.length} item(s) from ${result.pageCount} page(s) (${result.stopReason})`);
    storedValue = result;
  } else {
    const page = await sendRequest(step, requestUrl, step.body, logInfo, { saveTarget });
    storedValue = buildStoredValue(page, saveTarget);
  }

  if (typeof step.storeAs === "string" && step.storeAs.length > 0) {
    runtimeContext[step.storeAs] = storedValue;
    logInfo(`Stored API response in context.${step.storeAs} (status ${storedValue.status})`);
  }

  return null;
}

module.exports = {
  handleApiRequest,
};

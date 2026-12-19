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
 * Not in this file: Template interpolation, step orchestration and the "paginate" loop (apiPagination.js).
 * Key dependencies: Node.js fetch API and action-runner shared context.
 * See also: action-runner/interpolateContext.js, action-runner/runSteps.js
 */

const { registerSecretValue, registerSecretPaths } = require("../secretRegistry");
const { runPaginatedRequest } = require("./apiPagination");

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

function appendParamsToUrl(baseUrl, params = {}) {
  const parsedUrl = new URL(baseUrl);

  Object.entries(params).forEach(([parameterName, parameterValue]) => {
    if (parameterValue === undefined || parameterValue === null) {
      return;
    }

    if (Array.isArray(parameterValue)) {
      parameterValue.forEach((value) => parsedUrl.searchParams.append(parameterName, String(value)));
      return;
    }

    parsedUrl.searchParams.set(parameterName, String(parameterValue));
  });

  return parsedUrl.toString();
}

function buildRequestHeaders(step) {
  const requestHeaders = { ...(step.headers ?? {}) };

  if (step.auth?.type === "basic") {
    const username = step.auth.username ?? "";
    const password = step.auth.password ?? "";
    const encodedCredentials = Buffer.from(`${username}:${password}`, "utf8").toString("base64");

    requestHeaders.Authorization = `Basic ${encodedCredentials}`;
  }

  return requestHeaders;
}

function buildRequestBody(step, requestHeaders) {
  if (step.body === undefined) {
    return undefined;
  }

  const hasJsonContentType = Object.keys(requestHeaders).some((headerName) => {
    return headerName.toLowerCase() === "content-type";
  });

  if (typeof step.body === "string") {
    return step.body;
  }

  if (!hasJsonContentType) {
    requestHeaders["Content-Type"] = "application/json";
  }

  return JSON.stringify(step.body);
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

function collectResponseHeaders(response) {
  const responseHeaders = {};
  response.headers.forEach((headerValue, headerName) => {
    responseHeaders[headerName] = headerValue;
  });
  return responseHeaders;
}

/**
 * Sends one request and returns { ok, status, headers, body, linkHeader, url }; `url` is the final
 * URL after redirects. Response secrets are registered before the HTTP check, so an error body is
 * masked too. Throws on an HTTP error unless ignoreHttpErrors is set.
 */
async function sendRequest(step, requestUrl, body, logInfo, { pageLabel = "", allowJsonSuffix = false } = {}) {
  const requestMethod = (step.method ?? "GET").toUpperCase();
  const requestHeaders = buildRequestHeaders(step);
  const requestBody = buildRequestBody({ ...step, body }, requestHeaders);

  logInfo(`${requestMethod} ${requestUrl}${pageLabel}`);

  const requestOptions = {
    method: requestMethod,
    headers: requestHeaders,
  };

  if (requestBody !== undefined && !["GET", "HEAD", "OPTIONS"].includes(requestMethod)) {
    requestOptions.body = requestBody;
  }

  if (typeof step.timeout === "number" && step.timeout > 0) {
    requestOptions.signal = AbortSignal.timeout(step.timeout);
  }

  const response = await fetch(requestUrl, requestOptions);
  const responseBody = await parseResponseBody(response, { allowJsonSuffix });

  registerResponseSecrets(step, responseBody, logInfo);

  if (!response.ok && step.ignoreHttpErrors !== true) {
    const serializedResponseBody =
      typeof responseBody === "string" ? responseBody : JSON.stringify(responseBody);

    throw new Error(
      `[Action Runner] API request failed with status ${response.status} (${response.statusText}). Response: ${serializedResponseBody}`
    );
  }

  return {
    ok: response.ok,
    status: response.status,
    headers: collectResponseHeaders(response),
    body: responseBody,
    linkHeader: response.headers.get("link"),
    url: response.url || requestUrl,
  };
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

async function handleApiRequest(resources, step, logInfo, runtimeContext) {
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
    const page = await sendRequest(step, requestUrl, step.body, logInfo);
    storedValue = { status: page.status, headers: page.headers, body: page.body };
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

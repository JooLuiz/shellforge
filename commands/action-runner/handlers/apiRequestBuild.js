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
 * Role: Builds the parts of an apiRequest: URL query params, headers and the body (JSON, raw
 * string or form-encoded "form").
 * Not in this file: Sending the request or reading the response (apiRequestHandler.js).
 * Key dependencies: stepRetry.markNotRetryable.
 * See also: action-runner/handlers/apiRequestHandler.js, action-runner/apiRequestValidator.js
 */

const { markNotRetryable } = require("../stepRetry");
const { isContextTemplateReference } = require("../interpolateContext");

const METHODS_WITHOUT_BODY = ["GET", "HEAD", "OPTIONS"];
const FORM_CONTENT_TYPE = "application/x-www-form-urlencoded";
const FORM_SCALAR_TYPES = ["string", "number", "boolean"];
const FORM_ERROR_PREFIX = "[Action Runner] apiRequest form:";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function notRetryableFormError(message) {
  return markNotRetryable(new Error(`${FORM_ERROR_PREFIX} ${message}`));
}

/** True when `form` is an object with at least one key; an empty `{}` counts as not set. */
function hasFormEntries(step) {
  return isPlainObject(step.form) && Object.keys(step.form).length > 0;
}

/** True when `form` is one {{context.*}}/{{env.*}} placeholder, resolved to the fields when the step runs. */
function isFormPlaceholder(form) {
  return isContextTemplateReference(form);
}

/** True when `form` will (or may, for a placeholder) send fields: used for config checks before interpolation. */
function hasFormConfig(step) {
  return hasFormEntries(step) || isFormPlaceholder(step.form);
}

function findContentTypeHeader(headers) {
  if (!isPlainObject(headers)) {
    return undefined;
  }

  const headerName = Object.keys(headers).find((name) => name.toLowerCase() === "content-type");
  return headerName === undefined ? undefined : headers[headerName];
}

/**
 * Returns why the headers' Content-Type can't be used with "form", or null when it is missing or
 * form-encoded (parameters such as "; charset=UTF-8" are fine). With `skipTemplates`, a value that
 * still has a template is left for the run-time check.
 */
function findFormContentTypeIssue(headers, { skipTemplates = false } = {}) {
  const contentType = findContentTypeHeader(headers);
  if (contentType === undefined) {
    return null;
  }

  const text = String(contentType);
  if (skipTemplates && text.includes("{{")) {
    return null;
  }

  const mediaType = text.split(";")[0].trim().toLowerCase();
  if (mediaType === FORM_CONTENT_TYPE) {
    return null;
  }

  return `"form" sends ${FORM_CONTENT_TYPE}, but headers set Content-Type to "${text}"; remove the header or use "body"`;
}

function isFormValue(value) {
  if (Array.isArray(value)) {
    return value.every((entry) => FORM_SCALAR_TYPES.includes(typeof entry));
  }
  return FORM_SCALAR_TYPES.includes(typeof value);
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

function hasContentTypeHeader(requestHeaders) {
  return Object.keys(requestHeaders).some((headerName) => headerName.toLowerCase() === "content-type");
}

/**
 * Encodes `form` as application/x-www-form-urlencoded text. An array sends the key once per entry.
 * A value that is not a string, number, boolean or list of them (e.g. an object from a whole-field
 * placeholder) can't be fixed by retrying, so the error is marked not retryable.
 */
function encodeFormBody(form) {
  const formParams = new URLSearchParams();

  Object.entries(form).forEach(([fieldName, fieldValue]) => {
    if (!isFormValue(fieldValue)) {
      throw notRetryableFormError(`"form.${fieldName}" must be a string, number, boolean or a list of them`);
    }

    const values = Array.isArray(fieldValue) ? fieldValue : [fieldValue];
    values.forEach((value) => formParams.append(fieldName, String(value)));
  });

  return formParams.toString();
}

/**
 * Checks `form` after interpolation: a placeholder must have resolved to an object of fields, and
 * a Content-Type from the headers must be form-encoded. Both errors are marked not retryable.
 */
function assertFormReady(step, requestHeaders) {
  if (!isPlainObject(step.form)) {
    throw notRetryableFormError('"form" must resolve to an object of fields, e.g. { "grant_type": "refresh_token" }');
  }

  // An empty form counts as not set, so it doesn't conflict with a JSON "body" header.
  const contentTypeIssue = hasFormEntries(step) ? findFormContentTypeIssue(requestHeaders) : null;
  if (contentTypeIssue) {
    throw notRetryableFormError(contentTypeIssue);
  }
}

/** Returns the request body text and sets a Content-Type header when the step has none. */
function buildRequestBody(step, requestHeaders) {
  if (step.form !== undefined) {
    assertFormReady(step, requestHeaders);
  }

  if (hasFormEntries(step)) {
    if (!hasContentTypeHeader(requestHeaders)) {
      requestHeaders["Content-Type"] = FORM_CONTENT_TYPE;
    }
    return encodeFormBody(step.form);
  }

  if (step.body === undefined) {
    return undefined;
  }

  if (typeof step.body === "string") {
    return step.body;
  }

  if (!hasContentTypeHeader(requestHeaders)) {
    requestHeaders["Content-Type"] = "application/json";
  }

  return JSON.stringify(step.body);
}

module.exports = {
  METHODS_WITHOUT_BODY,
  FORM_SCALAR_TYPES,
  appendParamsToUrl,
  buildRequestHeaders,
  buildRequestBody,
  encodeFormBody,
  findFormContentTypeIssue,
  hasFormConfig,
  hasFormEntries,
  isFormPlaceholder,
  isFormValue,
  isPlainObject,
};

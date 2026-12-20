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
 * Role: Validates the apiRequest "paginate" option. Values must be written as plain strings and
 * numbers: templates are rejected, since paths and limits are checked at load time.
 * Not in this file: Running the pagination (handlers/apiPagination.js).
 * Key dependencies: apiPagination constants, stepFieldValidators.formatStepError.
 * See also: ui/src/renderer/tabs/custom-actions/utils/paginationStepValidation.ts
 */

const { formatStepError } = require("./stepFieldValidators");
const {
  PAGINATE_TYPES,
  PAGINATE_KEYS,
  TOKEN_ONLY_KEYS,
  TOKEN_IN_VALUES,
  ON_MAX_PAGES_VALUES,
  MAX_PAGES_LIMIT,
} = require("./handlers/apiPagination");
const { METHODS_WITHOUT_BODY, hasFormConfig } = require("./handlers/apiRequestBuild");
const PATH_KEYS = ["tokenPath", "tokenParam", "itemsPath", "stopPath"];

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readMethod(step) {
  return (typeof step.method === "string" ? step.method : "GET").toUpperCase();
}

function findPathIssue(paginate) {
  for (const key of PATH_KEYS) {
    const value = paginate[key];
    if (value === undefined) {
      continue;
    }

    if (typeof value !== "string" || value.trim().length === 0) {
      return `"paginate.${key}" must be a non-empty string`;
    }

    if (value.includes("{{")) {
      return `"paginate.${key}" can't use templates; write the name or path as plain text`;
    }
  }

  return null;
}

function findTokenIssue(step, paginate) {
  if (paginate.tokenPath === undefined) {
    return '"paginate.tokenPath" is required for token pagination (where the next token is in the response body)';
  }

  if (paginate.tokenParam === undefined) {
    return '"paginate.tokenParam" is required for token pagination (the name the token is sent back as)';
  }

  if (paginate.tokenIn !== undefined && !TOKEN_IN_VALUES.includes(paginate.tokenIn)) {
    return `"paginate.tokenIn" must be one of: ${TOKEN_IN_VALUES.join(", ")}`;
  }

  if (paginate.tokenIn === "body") {
    if (hasFormConfig(step)) {
      return '"paginate.tokenIn": "body" can\'t be used with "form"; send the token in the query ("tokenIn": "query")';
    }

    if (METHODS_WITHOUT_BODY.includes(readMethod(step))) {
      return `"paginate.tokenIn": "body" requires a method that sends a body (not ${METHODS_WITHOUT_BODY.join(", ")})`;
    }

    if (!isPlainObject(step.body)) {
      return '"paginate.tokenIn": "body" requires "body" to be a JSON object';
    }
  }

  return null;
}

function findLimitIssue(paginate) {
  const { maxPages, onMaxPages } = paginate;

  if (maxPages !== undefined && !(Number.isInteger(maxPages) && maxPages >= 1 && maxPages <= MAX_PAGES_LIMIT)) {
    return `"paginate.maxPages" must be a whole number from 1 to ${MAX_PAGES_LIMIT}`;
  }

  if (onMaxPages !== undefined && !ON_MAX_PAGES_VALUES.includes(onMaxPages)) {
    return `"paginate.onMaxPages" must be one of: ${ON_MAX_PAGES_VALUES.join(", ")}`;
  }

  return null;
}

/** Returns the first problem with `paginate` as a message, or null when it is valid. */
function findPaginateIssue(step) {
  const { paginate } = step;

  if (step.action !== "apiRequest") {
    return '"paginate" is only supported on apiRequest steps';
  }

  if (!isPlainObject(paginate)) {
    return '"paginate" must be an object like { "tokenPath": "nextPageToken", "tokenParam": "nextPageToken" }';
  }

  // HEAD returns no body, so the first page would always fail as "not JSON".
  if (readMethod(step) === "HEAD") {
    return '"paginate" can\'t be used with method HEAD (it returns no body)';
  }

  const unknownKey = Object.keys(paginate).find((key) => !PAGINATE_KEYS.includes(key));
  if (unknownKey) {
    return `"paginate" has unknown key "${unknownKey}". Supported: ${PAGINATE_KEYS.join(", ")}`;
  }

  const type = paginate.type ?? "token";
  if (!PAGINATE_TYPES.includes(type)) {
    return `"paginate.type" must be one of: ${PAGINATE_TYPES.join(", ")}`;
  }

  // Checked before the paths: a token key in link mode should be removed, not filled in.
  if (type === "link") {
    const tokenKey = TOKEN_ONLY_KEYS.find((key) => paginate[key] !== undefined);
    if (tokenKey) {
      return `"paginate.${tokenKey}" only applies to "type": "token" (link pagination follows the Link header)`;
    }
  }

  const pathIssue = findPathIssue(paginate);
  if (pathIssue) {
    return pathIssue;
  }

  if (type === "token") {
    const tokenIssue = findTokenIssue(step, paginate);
    if (tokenIssue) {
      return tokenIssue;
    }
  }

  return findLimitIssue(paginate);
}

function validatePaginate(step, actionName, stepIndex) {
  if (step.paginate === undefined) {
    return;
  }

  const issue = findPaginateIssue(step);
  if (issue) {
    throw new Error(formatStepError(actionName, stepIndex, issue));
  }
}

module.exports = {
  validatePaginate,
};

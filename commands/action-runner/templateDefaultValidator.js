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
 * Role: Rejects invalid templates when the config is validated: an unknown {{date.*}} key or a
 * {{date.*}} with "??", and templates with an invalid "?? default", so the error
 * shows up before the action runs instead of mid-run. This includes a quoted default holding "{" or
 * "}": the template pattern stops at "}", so such text would silently stay literal at run time.
 * Not in this file: Default parsing (templateDefault.js) and runtime interpolation (interpolateContext.js).
 * Key dependencies: templateDefault.findInvalidTemplateDefault, dateTemplate.findInvalidDateTemplate,
 * stepFieldValidators.formatStepError.
 * See also: action-runner/normalizeSteps.js
 */

const { findInvalidTemplateDefault } = require("./templateDefault");
const { findInvalidDateTemplate } = require("./dateTemplate");
const { formatStepError } = require("./stepFieldValidators");

// Keep these two lists in sync with NESTED_STEP_ARRAY_KEYS and RAW_FIELDS_BY_ACTION in runSteps.js.
// They are not imported because runSteps.js loads every step handler, which would pull the handlers
// (and a possible circular import) into config validation.

// Nested step arrays are validated step by step (with their own step index) by the recursion.
const NESTED_STEP_ARRAY_KEYS = new Set(["steps", "try", "catch", "finally", "then", "else"]);

// Fields that are never interpolated (transform rejects templates in its expression).
const RAW_FIELDS_BY_ACTION = {
  transform: new Set(["expression"]),
};

// A {{context.*}}/{{env.*}} placeholder whose "??" is followed by a quoted default, plus any "}}" after it.
const QUOTED_DEFAULT_REGEX = /\{\{\s*(?:context|env)\.[^}]*?\?\?\s*('[^']*'|"[^"]*")(\s*\}\})?/g;
const BRACE_CHARACTERS = /[{}]/;

function findBraceInDefaultString(text) {
  for (const [placeholderText, quotedDefault] of text.matchAll(QUOTED_DEFAULT_REGEX)) {
    if (BRACE_CHARACTERS.test(quotedDefault)) {
      return `default values can't contain "{" or "}": "${placeholderText}"`;
    }
  }

  return null;
}

/** Error message for the first quoted default holding "{" or "}" (searched deeply), or null. */
function findBraceInDefault(value) {
  if (typeof value === "string") {
    return findBraceInDefaultString(value);
  }

  const children = Array.isArray(value)
    ? value
    : value !== null && typeof value === "object"
      ? Object.values(value)
      : [];

  for (const child of children) {
    const errorMessage = findBraceInDefault(child);
    if (errorMessage) {
      return errorMessage;
    }
  }

  return null;
}

function validateTemplateDefaults(step, actionName, stepIndex) {
  const rawFields = RAW_FIELDS_BY_ACTION[step.action];

  for (const [fieldKey, fieldValue] of Object.entries(step)) {
    if (NESTED_STEP_ARRAY_KEYS.has(fieldKey) || rawFields?.has(fieldKey)) {
      continue;
    }

    // Date first, so a {{date.*}} with "??" gets the date message instead of a default-literal one.
    const errorMessage =
      findInvalidDateTemplate(fieldValue) ?? findInvalidTemplateDefault(fieldValue) ?? findBraceInDefault(fieldValue);
    if (errorMessage) {
      throw new Error(formatStepError(actionName, stepIndex, `"${fieldKey}": ${errorMessage}`));
    }
  }
}

module.exports = {
  validateTemplateDefaults,
};

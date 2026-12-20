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
 * Role: The {{date.*}} template scope: a fixed set of values computed from one Date per step
 * (now, localNow, today, time, timestamp), plus the config check for unknown keys and "??" defaults.
 * Local values use the runner process's time zone (TZ overrides it).
 * Not in this file: Template parsing (templateDefault.js) and interpolation (interpolateContext.js).
 * Key dependencies: templateDefault.splitTemplateExpression.
 * See also: action-runner/interpolateContext.js, action-runner/templateDefaultValidator.js
 */

const { TEMPLATE_REGEX, splitTemplateExpression } = require("./templateDefault");

const DATE_SCOPE = "date";

function padNumber(value, length = 2) {
  return String(value).padStart(length, "0");
}

function formatLocalDate(date) {
  return `${date.getFullYear()}-${padNumber(date.getMonth() + 1)}-${padNumber(date.getDate())}`;
}

function formatLocalTime(date) {
  return `${padNumber(date.getHours())}:${padNumber(date.getMinutes())}:${padNumber(date.getSeconds())}`;
}

/** Offset east of UTC in minutes (e.g. -180 for UTC-3) as "+HH:MM"/"-HH:MM"; UTC is "+00:00". */
function formatUtcOffset(offsetMinutes) {
  const sign = offsetMinutes < 0 ? "-" : "+";
  const absoluteMinutes = Math.abs(offsetMinutes);
  return `${sign}${padNumber(Math.floor(absoluteMinutes / 60))}:${padNumber(absoluteMinutes % 60)}`;
}

function formatLocalIso(date) {
  const milliseconds = padNumber(date.getMilliseconds(), 3);
  const offset = formatUtcOffset(-date.getTimezoneOffset());
  return `${formatLocalDate(date)}T${formatLocalTime(date)}.${milliseconds}${offset}`;
}

const DATE_VALUE_FORMATTERS = {
  now: (date) => date.toISOString(),
  localNow: formatLocalIso,
  today: formatLocalDate,
  time: formatLocalTime,
  timestamp: (date) => date.getTime(),
};

const DATE_TEMPLATE_KEYS = Object.keys(DATE_VALUE_FORMATTERS);
const DATE_KEYS_HINT = "use now, localNow, today, time or timestamp";

function isDateTemplateKey(key) {
  return Object.prototype.hasOwnProperty.call(DATE_VALUE_FORMATTERS, key);
}

/** Error message for one {{date.*}} template, or null when it is valid. */
function describeDateTemplateProblem(templateText, path, hasDefault) {
  if (hasDefault) {
    return `"${templateText}": date values always exist; remove the ?? default`;
  }

  if (!isDateTemplateKey(path)) {
    return `unknown date value in "${templateText}": ${DATE_KEYS_HINT}`;
  }

  return null;
}

/** Value of one {{date.*}} template for `now`; throws for an unknown key or a "??" default. */
function resolveDateTemplate(templateText, rawExpression, now) {
  const { path, hasDefault } = splitTemplateExpression(rawExpression);
  const problem = describeDateTemplateProblem(templateText.trim(), path, hasDefault);

  if (problem) {
    throw new Error(`[Action Runner] ${problem}`);
  }

  return DATE_VALUE_FORMATTERS[path](now);
}

function findInvalidDateTemplateInString(text) {
  for (const [templateText, scopeName, rawExpression] of text.matchAll(TEMPLATE_REGEX)) {
    if (scopeName !== DATE_SCOPE) {
      continue;
    }

    const { path, hasDefault } = splitTemplateExpression(rawExpression);
    const problem = describeDateTemplateProblem(templateText, path, hasDefault);
    if (problem) {
      return problem;
    }
  }

  return null;
}

/** Error message for the first invalid {{date.*}} template in a string, array or object (deep), or null. */
function findInvalidDateTemplate(value) {
  if (typeof value === "string") {
    return findInvalidDateTemplateInString(value);
  }

  const children = Array.isArray(value)
    ? value
    : value !== null && typeof value === "object"
      ? Object.values(value)
      : [];

  for (const child of children) {
    const errorMessage = findInvalidDateTemplate(child);
    if (errorMessage) {
      return errorMessage;
    }
  }

  return null;
}

module.exports = {
  DATE_SCOPE,
  DATE_TEMPLATE_KEYS,
  formatUtcOffset,
  resolveDateTemplate,
  findInvalidDateTemplate,
};

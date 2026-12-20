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
 * Role: Failure records and the end-of-loop summary for forEach "continueOnError".
 * Not in this file: The loop itself (forEachHandler.js).
 * Key dependencies: redactSecrets, so stored and thrown messages never carry secrets.
 * See also: action-runner/handlers/forEachHandler.js, action-runner/secretRegistry.js
 */

const { redactSecrets } = require("../secretRegistry");

const MAX_ITEM_LABEL_LENGTH = 60;
const LABELED_ITEM_TYPES = new Set(["string", "number", "boolean"]);

function toErrorMessage(error) {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

/**
 * Short label for a list entry, or null for objects/arrays (too long to read in a summary line).
 * Secrets are masked before truncating, so a cut-off secret can't leak its first characters.
 */
function describeItem(item) {
  if (!LABELED_ITEM_TYPES.has(typeof item)) {
    return null;
  }

  const label = redactSecrets(String(item));
  return label.length > MAX_ITEM_LABEL_LENGTH
    ? `${label.slice(0, MAX_ITEM_LABEL_LENGTH - 3)}...`
    : label;
}

/** { index, item?, error }: "item" only in list mode; "error" is already masked. */
function createFailureRecord(iterationIndex, item, isListMode, error) {
  const record = { index: iterationIndex };

  if (isListMode) {
    record.item = item;
  }

  record.error = redactSecrets(toErrorMessage(error));
  return record;
}

function formatFailureLine(failure) {
  const itemLabel = "item" in failure ? describeItem(failure.item) : null;
  const labelSuffix = itemLabel === null ? "" : ` (${itemLabel})`;
  return `- iteration ${failure.index + 1}${labelSuffix}: ${failure.error}`;
}

function formatFailureSummary(failures, totalIterations) {
  const header = `[Action Runner] forEach: ${failures.length} of ${totalIterations} iteration(s) failed:`;
  return redactSecrets([header, ...failures.map(formatFailureLine)].join("\n"));
}

module.exports = {
  describeItem,
  createFailureRecord,
  formatFailureSummary,
};

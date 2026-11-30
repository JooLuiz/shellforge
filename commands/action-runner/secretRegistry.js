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
 * Role: Tracks secret values resolved during a run and masks them in log text.
 * Not in this file: Template resolution (interpolateContext.js) and log output (utils/logger.js).
 * Key dependencies: none (process-wide registry; one action-runner process = one run).
 * See also: action-runner/interpolateContext.js, action-runner/action-runner.js
 */

const MIN_SECRET_LENGTH = 4;
const REDACTED_PLACEHOLDER = "***";

const registeredSecrets = new Set();

// null = every {{env.*}} value is masked; a Set = only the listed env names are masked.
let secretEnvNames = null;

function addSecretText(secretText) {
  if (secretText.length < MIN_SECRET_LENGTH) {
    return;
  }

  registeredSecrets.add(secretText);

  // Also mask the form the secret takes inside JSON text (escaped quotes, backslashes, newlines).
  const jsonEscapedText = JSON.stringify(secretText).slice(1, -1);
  if (jsonEscapedText !== secretText) {
    registeredSecrets.add(jsonEscapedText);
  }
}

function registerSecret(value) {
  if (value === undefined || value === null || typeof value === "object") {
    return;
  }

  const secretText = String(value);
  addSecretText(secretText);

  // Multi-line secrets (PEM keys, pretty-printed JSON) may later be logged one line at a time.
  if (/[\r\n]/.test(secretText)) {
    secretText.split(/\r?\n/).forEach((line) => addSecretText(line.trim()));
  }
}

/** Registers a value marked secret: strings anywhere inside it; numbers/booleans in objects are skipped. */
function registerSecretValue(value) {
  if (Array.isArray(value)) {
    value.forEach(registerSecretValue);
    return;
  }

  if (value !== null && typeof value === "object") {
    Object.values(value).forEach(registerSecretValue);
    return;
  }

  if (typeof value === "string") {
    registerSecret(value);
  }
}

function toEnvNameSet(envNames) {
  return new Set(
    envNames
      .map((envName) => String(envName).trim())
      .filter((envName) => envName.length > 0)
  );
}

function initSecretEnv(envNames) {
  secretEnvNames = Array.isArray(envNames) ? toEnvNameSet(envNames) : null;
}

/**
 * Applies a child action's secretEnv for the duration of its run and returns a function that
 * restores the parent's setting. A child without secretEnv masks every env value (as it would
 * when run on its own); a child with a list adds its names to the parent's list.
 */
function enterSecretEnvScope(envNames) {
  const parentSecretEnvNames = secretEnvNames;

  if (parentSecretEnvNames === null || !Array.isArray(envNames)) {
    secretEnvNames = null;
  } else {
    secretEnvNames = new Set([...parentSecretEnvNames, ...toEnvNameSet(envNames)]);
  }

  return function restoreSecretEnvScope() {
    secretEnvNames = parentSecretEnvNames;
  };
}

function shouldMaskEnv(envName) {
  return secretEnvNames === null || secretEnvNames.has(envName);
}

function redactSecrets(text) {
  if (typeof text !== "string" || registeredSecrets.size === 0) {
    return text;
  }

  const secretsLongestFirst = Array.from(registeredSecrets).sort(
    (leftSecret, rightSecret) => rightSecret.length - leftSecret.length
  );

  return secretsLongestFirst.reduce(
    (redactedText, secret) => redactedText.split(secret).join(REDACTED_PLACEHOLDER),
    text
  );
}

function clearSecrets() {
  registeredSecrets.clear();
  secretEnvNames = null;
}

module.exports = {
  registerSecret,
  registerSecretValue,
  initSecretEnv,
  enterSecretEnvScope,
  shouldMaskEnv,
  redactSecrets,
  clearSecrets,
  MIN_SECRET_LENGTH,
  REDACTED_PLACEHOLDER,
};

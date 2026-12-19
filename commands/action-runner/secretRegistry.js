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
 * Role: Tracks secret values resolved during a run (process-wide: one action-runner process = one run)
 * and masks them in log text.
 * Not in this file: Template resolution (interpolateContext.js) and log output (utils/logger.js).
 * Key dependencies: objectPath.js (dot-path lookup for secretPaths).
 * See also: action-runner/interpolateContext.js, action-runner/action-runner.js
 */

const { getOwnValueByPath } = require("./objectPath");

// Masking is a plain substring replace, so short common values would hide ordinary log text.
// Explicit secrets (a whole value marked secret, or a name listed in secretEnv) need 4+ characters.
const MIN_SECRET_LENGTH = 4;
// Implicit secrets (fields inside a secret body, lines of a multi-line secret, env values masked
// only by the mask-all default) need 8+ characters, so values like "3600" or "prod" stay readable.
const MIN_IMPLICIT_SECRET_LENGTH = 8;
const REDACTED_PLACEHOLDER = "***";

const registeredSecrets = new Set();
let sortedSecretsCache = null;

// null = every {{env.*}} value is masked; a Set = only the listed env names are masked.
let secretEnvNames = null;

function addSecretForm(secretForm) {
  if (!registeredSecrets.has(secretForm)) {
    registeredSecrets.add(secretForm);
    sortedSecretsCache = null;
  }
}

function addSecretText(secretText, minLength = MIN_SECRET_LENGTH) {
  if (secretText.length < minLength) {
    return;
  }

  addSecretForm(secretText);

  // Also mask the forms the secret takes inside JSON text and URL query strings.
  addSecretForm(JSON.stringify(secretText).slice(1, -1));
  addSecretForm(encodeURIComponent(secretText));
  addSecretForm(new URLSearchParams({ v: secretText }).toString().slice(2));
}

function registerSecret(value, minLength = MIN_SECRET_LENGTH) {
  if (value === undefined || value === null || typeof value === "object") {
    return;
  }

  const secretText = String(value);
  addSecretText(secretText, minLength);

  // Multi-line secrets (PEM keys, pretty-printed JSON) may later be logged one line at a time.
  if (/[\r\n]/.test(secretText)) {
    secretText
      .split(/\r?\n/)
      .forEach((line) => addSecretText(line.trim(), MIN_IMPLICIT_SECRET_LENGTH));
  }
}

function isMaskableScalar(value) {
  return typeof value === "string" || typeof value === "number";
}

function registerNestedSecretValue(value) {
  if (value !== null && typeof value === "object") {
    Object.values(value).forEach(registerNestedSecretValue);
    return;
  }

  if (isMaskableScalar(value)) {
    registerSecret(value, MIN_IMPLICIT_SECRET_LENGTH);
  }
}

/**
 * Registers a value marked secret. A top-level string/number is an explicit secret (4+ chars);
 * strings/numbers inside objects or arrays are implicit (8+ chars). Booleans are skipped.
 */
function registerSecretValue(value) {
  if (value !== null && typeof value === "object") {
    registerNestedSecretValue(value);
    return;
  }

  if (isMaskableScalar(value)) {
    registerSecret(value);
  }
}

/**
 * Registers only the values at the given dot paths of a secret object (e.g. an API response body).
 * A single value at a path needs 4+ characters; values inside a listed object or array need 8+.
 * Returns the paths that were not found as own fields or hold no maskable value (null, boolean).
 */
function registerSecretPaths(source, secretPaths) {
  const missingPaths = [];

  secretPaths.forEach((secretPath) => {
    const { found, value: pathValue } = getOwnValueByPath(source, secretPath);
    const isMaskable = isMaskableScalar(pathValue) || (pathValue !== null && typeof pathValue === "object");

    if (!found || !isMaskable) {
      missingPaths.push(secretPath);
      return;
    }

    registerSecretValue(pathValue);
  });

  return missingPaths;
}

/** Env names are case-insensitive on Windows, so compare them lower-cased there. */
function normalizeEnvName(envName, platform = process.platform) {
  const trimmedName = String(envName).trim();
  return platform === "win32" ? trimmedName.toLowerCase() : trimmedName;
}

function toEnvNameSet(envNames) {
  return new Set(
    envNames
      .map((envName) => normalizeEnvName(envName))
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
  return secretEnvNames === null || secretEnvNames.has(normalizeEnvName(envName));
}

/** Registers a resolved {{env.*}} value: listed names are explicit, the mask-all default implicit. */
function registerEnvSecret(envName, envValue) {
  if (!shouldMaskEnv(envName)) {
    return;
  }

  registerSecret(envValue, secretEnvNames === null ? MIN_IMPLICIT_SECRET_LENGTH : MIN_SECRET_LENGTH);
}

function getSecretsLongestFirst() {
  if (sortedSecretsCache === null) {
    sortedSecretsCache = Array.from(registeredSecrets).sort(
      (leftSecret, rightSecret) => rightSecret.length - leftSecret.length
    );
  }

  return sortedSecretsCache;
}

function redactSecrets(text) {
  if (typeof text !== "string" || registeredSecrets.size === 0) {
    return text;
  }

  return getSecretsLongestFirst().reduce(
    (redactedText, secret) => redactedText.split(secret).join(REDACTED_PLACEHOLDER),
    text
  );
}

function clearSecrets() {
  registeredSecrets.clear();
  sortedSecretsCache = null;
  secretEnvNames = null;
}

module.exports = {
  registerSecret,
  registerSecretValue,
  registerSecretPaths,
  initSecretEnv,
  enterSecretEnvScope,
  shouldMaskEnv,
  registerEnvSecret,
  normalizeEnvName,
  redactSecrets,
  clearSecrets,
  MIN_SECRET_LENGTH,
  MIN_IMPLICIT_SECRET_LENGTH,
  REDACTED_PLACEHOLDER,
};

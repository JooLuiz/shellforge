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
const MAX_SECRET_LENGTH = 1024;
const REDACTED_PLACEHOLDER = "***";

const registeredSecrets = new Set();

// null = every {{env.*}} value is masked; a Set = only the listed env names are masked.
let secretEnvNames = null;

function registerSecret(value) {
  if (value === undefined || value === null || typeof value === "object") {
    return;
  }

  const secretText = String(value);
  if (secretText.length < MIN_SECRET_LENGTH || secretText.length > MAX_SECRET_LENGTH) {
    return;
  }

  registeredSecrets.add(secretText);
}

function registerSecretValue(value) {
  if (Array.isArray(value)) {
    value.forEach(registerSecretValue);
    return;
  }

  if (value !== null && typeof value === "object") {
    Object.values(value).forEach(registerSecretValue);
    return;
  }

  if (typeof value === "string" || typeof value === "number") {
    registerSecret(value);
  }
}

function initSecretEnv(envNames) {
  secretEnvNames = Array.isArray(envNames) ? new Set(envNames) : null;
}

function extendSecretEnv(envNames) {
  if (secretEnvNames === null || !Array.isArray(envNames)) {
    return;
  }

  envNames.forEach((envName) => secretEnvNames.add(envName));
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
  extendSecretEnv,
  shouldMaskEnv,
  redactSecrets,
  clearSecrets,
  MIN_SECRET_LENGTH,
  MAX_SECRET_LENGTH,
  REDACTED_PLACEHOLDER,
};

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
 * Role: Builds the child-process environment for a shell step (step env + optional WSLENV forwarding).
 * Not in this file: Command execution and output handling (shellHandler.js).
 * Key dependencies: none; platform is injectable so Windows rules can be tested anywhere.
 * See also: action-runner/handlers/shellHandler.js
 */

const WSLENV_KEY = "WSLENV";
const WSLENV_SEPARATOR = ":";
const WSLENV_UNIX_FLAG = "/u";

function hasStepEnv(step) {
  return step.env !== null && typeof step.env === "object" && !Array.isArray(step.env);
}

function mergeWslEnv(existingWslEnv, envKeys) {
  const existingEntries = (existingWslEnv ?? "")
    .split(WSLENV_SEPARATOR)
    .filter((entry) => entry.length > 0);
  const existingNames = new Set(existingEntries.map((entry) => entry.split("/")[0]));
  const addedEntries = envKeys
    .filter((envKey) => !existingNames.has(envKey))
    .map((envKey) => `${envKey}${WSLENV_UNIX_FLAG}`);

  return [...existingEntries, ...addedEntries].join(WSLENV_SEPARATOR);
}

// Windows env names are case-insensitive: reuse an existing key's casing so the child never gets duplicates.
function findEnvKey(env, envKey, isWindows) {
  if (!isWindows) {
    return envKey;
  }

  const lowerKey = envKey.toLowerCase();
  return Object.keys(env).find((existingKey) => existingKey.toLowerCase() === lowerKey) ?? envKey;
}

// Interpolation can resolve a full {{context.*}} template to an object; pass it as JSON, not "[object Object]".
function toEnvString(envValue) {
  if (envValue === undefined || envValue === null) {
    return "";
  }

  return typeof envValue === "object" ? JSON.stringify(envValue) : String(envValue);
}

function buildProcessEnv(step, baseEnv = process.env, platform = process.platform) {
  if (!hasStepEnv(step)) {
    return undefined;
  }

  const isWindows = platform === "win32";
  const processEnv = { ...baseEnv };

  Object.entries(step.env).forEach(([envKey, envValue]) => {
    processEnv[findEnvKey(processEnv, envKey, isWindows)] = toEnvString(envValue);
  });

  if (step.forwardEnvToWsl === true) {
    const wslEnvKey = findEnvKey(processEnv, WSLENV_KEY, isWindows);
    processEnv[wslEnvKey] = mergeWslEnv(processEnv[wslEnvKey], Object.keys(step.env));
  }

  return processEnv;
}

module.exports = {
  hasStepEnv,
  buildProcessEnv,
  findEnvKey,
  mergeWslEnv,
};

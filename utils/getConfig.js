/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { getPackagedUserDataRoot, resolveAppDataPath } = require("./shellforgePaths");

function getRuntimeRoot() {
  return path.resolve(__dirname, "..");
}

function hasConfigAtRoot(rootPath) {
  const configPath = path.join(rootPath, "config", "config.json");
  return fs.existsSync(configPath);
}

function resolveUserDataRootFromInputs({
  envUserDataRoot,
  runtimeRoot,
  appDataPath,
}) {
  if (typeof envUserDataRoot === "string" && envUserDataRoot.trim().length > 0) {
    return path.resolve(envUserDataRoot.trim());
  }

  const resolvedRuntimeRoot = path.resolve(runtimeRoot);
  if (hasConfigAtRoot(resolvedRuntimeRoot)) {
    return resolvedRuntimeRoot;
  }

  if (typeof appDataPath === "string" && appDataPath.trim().length > 0) {
    return getPackagedUserDataRoot(appDataPath.trim());
  }

  return resolvedRuntimeRoot;
}

function resolveUserDataRoot() {
  return resolveUserDataRootFromInputs({
    envUserDataRoot: process.env.SHELLFORGE_USER_DATA,
    runtimeRoot: getRuntimeRoot(),
    appDataPath: resolveAppDataPath({
      platform: process.platform,
      env: process.env,
      homeDir: os.homedir(),
    }),
  });
}

function readConfigFile(configPath) {
  if (!fs.existsSync(configPath)) {
    throw new Error(`Config file not found at ${configPath}`);
  }

  return JSON.parse(fs.readFileSync(configPath, "utf8"));
}

async function getConfigs() {
  const configPath = path.join(resolveUserDataRoot(), "config", "config.json");
  return readConfigFile(configPath);
}

module.exports = {
  getConfigs,
  resolveUserDataRoot,
  resolveUserDataRootFromInputs,
};

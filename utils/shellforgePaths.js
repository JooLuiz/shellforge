/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

const path = require("node:path");

// Keep in sync with ui/src/main/services/shellforgeRuntimeLayout.ts.
const SHELLFORGE_APP_DATA_DIR_NAME = "ShellForge";
const USER_DATA_REPO_DIR_NAME = "shellforge-data";

function getPackagedUserDataRoot(appDataPath) {
  return path.join(appDataPath, SHELLFORGE_APP_DATA_DIR_NAME, USER_DATA_REPO_DIR_NAME);
}

function hasText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * The per-user app data folder, like Electron's app.getPath("appData"): APPDATA on Windows,
 * else $XDG_CONFIG_HOME (ignored when empty) or ~/.config. Undefined when nothing is known.
 */
function resolveAppDataPath({ platform, env, homeDir }) {
  if (platform === "win32") {
    return env.APPDATA;
  }

  if (hasText(env.XDG_CONFIG_HOME)) {
    return env.XDG_CONFIG_HOME.trim();
  }

  return hasText(homeDir) ? path.join(homeDir, ".config") : undefined;
}

module.exports = {
  SHELLFORGE_APP_DATA_DIR_NAME,
  USER_DATA_REPO_DIR_NAME,
  getPackagedUserDataRoot,
  resolveAppDataPath,
};

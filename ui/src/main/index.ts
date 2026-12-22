/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

import { app, BrowserWindow } from "electron";
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_WINDOW_BACKGROUND } from "../shared/themeBridge";
import { registerBrowserProfilesIpcHandlers } from "./ipc/browserProfiles";
import { registerPathsIpcHandlers } from "./ipc/paths";
import { registerCustomActionsIpcHandlers } from "./ipc/customActions";
import { registerConfigIpcHandlers } from "./ipc/config";
import { registerProfileIpcHandlers } from "./ipc/profile";
import { registerScheduledTasksIpcHandlers } from "./ipc/scheduledTasks";
import { registerThemeIpcHandlers } from "./ipc/theme";
import { registerLocaleIpcHandlers } from "./ipc/locale";
import { openExternalHttpUrl } from "./openExternalUrl";
import { resolveWindowIconPath } from "./windowIconPath";
import { configurePackagedUserDataPath } from "./services/configurePackagedUserDataPath";
import { ensurePackagedUserData } from "./services/packagedDataBootstrap";
import { stopAllRuns } from "./services/customActionRuns";
import { getProfileSyncService } from "./services/profileSyncService";

configurePackagedUserDataPath();

const WINDOWS_APP_USER_MODEL_ID = "app.shellforge";
const PROFILE_SYNC_QUIT_TIMEOUT_MS = 5000;

let mainBrowserWindow: BrowserWindow | null = null;

function resolvePreloadPath(): string {
  const preloadMjsPath = path.join(__dirname, "../preload/index.mjs");
  if (fs.existsSync(preloadMjsPath)) {
    return preloadMjsPath;
  }

  const preloadJsPath = path.join(__dirname, "../preload/index.js");
  if (fs.existsSync(preloadJsPath)) {
    return preloadJsPath;
  }

  throw new Error(
    `Preload script not found. Checked paths: "${preloadMjsPath}" and "${preloadJsPath}".`
  );
}

function createWindow(): void {
  const preloadPath = resolvePreloadPath();
  const windowIconPath = resolveWindowIconPath();

  const browserWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    icon: windowIconPath,
    backgroundColor: DEFAULT_WINDOW_BACKGROUND,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainBrowserWindow = browserWindow;
  browserWindow.on("closed", () => {
    if (mainBrowserWindow === browserWindow) {
      mainBrowserWindow = null;
    }
  });

  // $PROFILE may have been edited outside ShellForge; compare again when the user comes back.
  browserWindow.on("focus", () => {
    void getProfileSyncService().verify();
  });

  browserWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalHttpUrl(url);
    return { action: "deny" };
  });

  browserWindow.setTitle("ShellForge");

  if (process.env.ELECTRON_RENDERER_URL) {
    browserWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    browserWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}

app.whenReady().then(() => {
  if (process.platform === "win32") {
    app.setAppUserModelId(WINDOWS_APP_USER_MODEL_ID);
  }

  ensurePackagedUserData();

  registerConfigIpcHandlers();
  registerProfileIpcHandlers();
  registerScheduledTasksIpcHandlers();
  registerBrowserProfilesIpcHandlers();
  registerPathsIpcHandlers();
  registerCustomActionsIpcHandlers();
  registerThemeIpcHandlers(() => mainBrowserWindow);
  registerLocaleIpcHandlers(() => mainBrowserWindow);
  createWindow();
  // Compare $PROFILE with the saved config once; a mismatch is shown, never written here.
  void getProfileSyncService().verify();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

let hasFlushedProfileSync = false;

// Windows doesn't end child processes with their parent, so stop actions started from Run Now.
// A queued $PROFILE sync is written before quitting (bounded by a timeout).
app.on("before-quit", (event) => {
  stopAllRuns();
  const profileSync = getProfileSyncService();
  if (hasFlushedProfileSync || !profileSync.hasPendingWork()) {
    return;
  }
  event.preventDefault();
  hasFlushedProfileSync = true;
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, PROFILE_SYNC_QUIT_TIMEOUT_MS));
  void Promise.race([profileSync.flush(), timeout]).finally(() => {
    app.quit();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

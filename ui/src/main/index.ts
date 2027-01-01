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
import { registerAppIpcHandlers } from "./ipc/registerAppIpcHandlers";
import { openExternalHttpUrl } from "./openExternalUrl";
import { createBeforeQuitHandler, verifyProfileSyncIfSupported } from "./profileSyncLifecycle";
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
    verifyProfileSyncIfSupported();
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

  registerAppIpcHandlers(() => mainBrowserWindow);
  createWindow();
  // Compare $PROFILE with the saved config once; a mismatch is shown, never written here.
  verifyProfileSyncIfSupported();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Windows doesn't end child processes with their parent, and elsewhere the runner is a detached
// process group, so stop actions started from Run Now. On Windows a queued $PROFILE sync is
// written before quitting (bounded by a timeout).
app.on(
  "before-quit",
  createBeforeQuitHandler({
    stopAllRuns,
    getProfileSync: getProfileSyncService,
    quit: () => app.quit(),
    timeoutMs: PROFILE_SYNC_QUIT_TIMEOUT_MS,
  }),
);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

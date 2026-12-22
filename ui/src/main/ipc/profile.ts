import { BrowserWindow, ipcMain, shell } from "electron";
import path from "node:path";
import type { ProfileSyncEvent } from "../../shared/types";
import { IPC_CHANNELS } from "./channels";
import { getProfileStatus } from "../services/profileBlock";
import { findNearestExistingDirectory } from "../services/profileHealth";
import { resolveProfilePath } from "../services/profilePath";
import { getProfileSyncService, setProfileSyncBroadcaster } from "../services/profileSyncService";

function broadcastProfileSyncEvent(event: ProfileSyncEvent): void {
  for (const browserWindow of BrowserWindow.getAllWindows()) {
    if (browserWindow.isDestroyed() || browserWindow.webContents.isDestroyed()) {
      continue;
    }
    browserWindow.webContents.send(IPC_CHANNELS.profileSyncStateChanged, event);
  }
}

export function registerProfileIpcHandlers(): void {
  setProfileSyncBroadcaster(broadcastProfileSyncEvent);
  const profileSync = getProfileSyncService();

  ipcMain.handle(IPC_CHANNELS.profileStatus, () => {
    return getProfileStatus();
  });

  ipcMain.handle(IPC_CHANNELS.profileSyncState, () => {
    // A (re)loaded window asks for the state: compare again; a change arrives as an event.
    void profileSync.verify();
    return profileSync.getState();
  });

  ipcMain.handle(IPC_CHANNELS.profileSyncNow, () => {
    return profileSync.syncNow();
  });

  ipcMain.handle(IPC_CHANNELS.profileOpenFolder, async () => {
    const profilePath = await resolveProfilePath();
    const profileDirectoryPath = path.dirname(profilePath);
    // The folder may not exist yet (the first sync creates it): open its closest parent then.
    void shell.openPath(findNearestExistingDirectory(profileDirectoryPath) ?? profileDirectoryPath);
  });
}

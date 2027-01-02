import { ipcMain } from "electron";
import type { AppConfig } from "../../shared/types";
import { isWindowsPlatform } from "../../shared/platform";
import { IPC_CHANNELS } from "./channels";
import { readConfig, writeConfig } from "../services/configService";
import { getProfileSyncService } from "../services/profileSyncService";

export function registerConfigIpcHandlers(platform: NodeJS.Platform = process.platform): void {
  // $PROFILE sync runs PowerShell, so it exists only on Windows.
  const syncsProfile = isWindowsPlatform(platform);

  ipcMain.handle(IPC_CHANNELS.configRead, () => {
    return readConfig();
  });

  // Saves return once config.json is written; $PROFILE is synced in the background.
  ipcMain.handle(IPC_CHANNELS.configWrite, (_event, config: AppConfig) => {
    writeConfig(config);
    if (syncsProfile) {
      getProfileSyncService().schedule();
    }
  });
}

import { ipcMain } from "electron";
import type { AppConfig } from "../../shared/types";
import { IPC_CHANNELS } from "./channels";
import { readConfig, writeConfig } from "../services/configService";
import { getProfileSyncService } from "../services/profileSyncService";

export function registerConfigIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.configRead, () => {
    return readConfig();
  });

  // Saves return once config.json is written; $PROFILE is synced in the background.
  ipcMain.handle(IPC_CHANNELS.configWrite, (_event, config: AppConfig) => {
    writeConfig(config);
    getProfileSyncService().schedule();
  });
}

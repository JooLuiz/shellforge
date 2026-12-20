import { ipcMain } from "electron";
import { listProtectedDeletePaths } from "../services/protectedPathsService";
import { IPC_CHANNELS } from "./channels";

export function registerPathsIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.pathsProtectedDeleteTargets, () => listProtectedDeletePaths());
}

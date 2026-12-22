import { ipcMain } from "electron";
import type { DeleteScheduledTaskOptions, ScheduledTaskInput } from "../../shared/types";
import { IPC_CHANNELS } from "./channels";
import {
  deleteScheduledTask,
  listScheduledTasks,
  removeLeftoverScheduledTask,
  saveScheduledTask,
  toggleScheduledTask,
} from "../services/scheduledTasksService";
import { getScheduledTaskPrivilegesStatus } from "../services/windowsPrivileges";

export function registerScheduledTasksIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.scheduledTasksList, async () => {
    return await listScheduledTasks();
  });

  ipcMain.handle(IPC_CHANNELS.scheduledTasksSave, async (_event, input: ScheduledTaskInput) => {
    return await saveScheduledTask(input);
  });

  ipcMain.handle(
    IPC_CHANNELS.scheduledTasksDelete,
    async (_event, fileName: string, options?: DeleteScheduledTaskOptions) => {
      await deleteScheduledTask(fileName, { unregister: options?.unregister === true });
    },
  );

  ipcMain.handle(IPC_CHANNELS.scheduledTasksRemoveLeftover, async (_event, taskName: string) => {
    await removeLeftoverScheduledTask(taskName);
  });

  ipcMain.handle(
    IPC_CHANNELS.scheduledTasksToggle,
    async (_event, fileName: string, isEnabled: boolean) => {
      await toggleScheduledTask(fileName, isEnabled);
    },
  );

  ipcMain.handle(IPC_CHANNELS.scheduledTasksPrivileges, () => {
    return getScheduledTaskPrivilegesStatus();
  });
}

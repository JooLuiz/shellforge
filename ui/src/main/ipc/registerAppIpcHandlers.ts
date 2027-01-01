import type { BrowserWindow } from "electron";
import { isWindowsPlatform } from "../../shared/platform";
import { registerBrowserProfilesIpcHandlers } from "./browserProfiles";
import { registerConfigIpcHandlers } from "./config";
import { registerCustomActionsIpcHandlers } from "./customActions";
import { registerLocaleIpcHandlers } from "./locale";
import { registerPathsIpcHandlers } from "./paths";
import { registerProfileIpcHandlers } from "./profile";
import { registerScheduledTasksIpcHandlers } from "./scheduledTasks";
import { registerThemeIpcHandlers } from "./theme";

/** Registers every IPC handler; $PROFILE and scheduled tasks (PowerShell) only on Windows. */
export function registerAppIpcHandlers(
  getMainWindow: () => BrowserWindow | null,
  platform: NodeJS.Platform = process.platform,
): void {
  registerConfigIpcHandlers(platform);
  if (isWindowsPlatform(platform)) {
    registerProfileIpcHandlers();
    registerScheduledTasksIpcHandlers();
  }
  registerBrowserProfilesIpcHandlers();
  registerPathsIpcHandlers();
  registerCustomActionsIpcHandlers();
  registerThemeIpcHandlers(getMainWindow);
  registerLocaleIpcHandlers(getMainWindow);
}

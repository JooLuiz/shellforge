/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

import { contextBridge, ipcRenderer } from "electron";
import type { Locale } from "../shared/i18n/types";
import type { ThemeMode } from "../shared/themeBridge";
import type {
  AppApi,
  AppConfig,
  DeleteScheduledTaskOptions,
  ProfileSyncEvent,
  RunCustomActionInput,
  RunOutputEvent,
  ScheduledTaskInput,
  ScheduledTaskPrivilegesStatus,
} from "../shared/types";
import { IPC_CHANNELS } from "../main/ipc/channels";
import { isLocale } from "../shared/i18n";
import { isProfileSyncEvent } from "../shared/profileSyncEvent";
import { isRunOutputEvent } from "../shared/runOutputEvent";

function subscribeIpcEvent<T>(
  channel: string,
  callback: (payload: T) => void,
  validator: (payload: unknown) => payload is T,
): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: unknown): void => {
    if (validator(payload)) {
      callback(payload);
    }
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

const api: AppApi = {
  platform: process.platform,
  config: {
    read: async () => ipcRenderer.invoke(IPC_CHANNELS.configRead),
    write: async (config: AppConfig) => ipcRenderer.invoke(IPC_CHANNELS.configWrite, config),
  },
  profile: {
    status: async () => ipcRenderer.invoke(IPC_CHANNELS.profileStatus),
    syncState: async () => ipcRenderer.invoke(IPC_CHANNELS.profileSyncState),
    syncNow: async () => ipcRenderer.invoke(IPC_CHANNELS.profileSyncNow),
    onSyncStateChanged: (callback) =>
      subscribeIpcEvent<ProfileSyncEvent>(
        IPC_CHANNELS.profileSyncStateChanged,
        callback,
        isProfileSyncEvent,
      ),
    openFolder: async () => ipcRenderer.invoke(IPC_CHANNELS.profileOpenFolder),
  },
  scheduledTasks: {
    list: async () => ipcRenderer.invoke(IPC_CHANNELS.scheduledTasksList),
    save: async (input: ScheduledTaskInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.scheduledTasksSave, input),
    delete: async (fileName: string, options?: DeleteScheduledTaskOptions) =>
      ipcRenderer.invoke(IPC_CHANNELS.scheduledTasksDelete, fileName, options),
    removeLeftover: async (taskName: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.scheduledTasksRemoveLeftover, taskName),
    toggle: async (fileName: string, isEnabled: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.scheduledTasksToggle, fileName, isEnabled),
    getPrivileges: async (): Promise<ScheduledTaskPrivilegesStatus> =>
      ipcRenderer.invoke(IPC_CHANNELS.scheduledTasksPrivileges),
  },
  customActions: {
    run: async (input: RunCustomActionInput) => ipcRenderer.invoke(IPC_CHANNELS.customActionsRun, input),
    stop: async (runId: string) => ipcRenderer.invoke(IPC_CHANNELS.customActionsStop, runId),
    onOutput: (callback) =>
      subscribeIpcEvent<RunOutputEvent>(IPC_CHANNELS.customActionsOutput, callback, isRunOutputEvent),
  },
  browserProfiles: {
    list: async () => ipcRenderer.invoke(IPC_CHANNELS.browserProfilesList),
  },
  paths: {
    protectedDeleteTargets: async () => ipcRenderer.invoke(IPC_CHANNELS.pathsProtectedDeleteTargets),
  },
  theme: {
    set: async (theme: ThemeMode) => ipcRenderer.invoke(IPC_CHANNELS.themeSet, theme),
  },
  locale: {
    sync: async (locale: Locale) => ipcRenderer.invoke(IPC_CHANNELS.localeSync, locale),
    get: async () => ipcRenderer.invoke(IPC_CHANNELS.localeGet),
    onChanged: (callback) =>
      subscribeIpcEvent<Locale>(IPC_CHANNELS.localeChanged, callback, isLocale),
  },
  app: {
    onNewCustomAction: (callback) => {
      const listener = (): void => {
        callback();
      };
      ipcRenderer.on(IPC_CHANNELS.appNewCustomAction, listener);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.appNewCustomAction, listener);
      };
    },
    onNewScheduledTask: (callback) => {
      const listener = (): void => {
        callback();
      };
      ipcRenderer.on(IPC_CHANNELS.appNewScheduledTask, listener);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.appNewScheduledTask, listener);
      };
    },
  },
};

contextBridge.exposeInMainWorld("api", api);

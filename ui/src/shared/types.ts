export type { PredefinedCommandKey } from "./predefinedCommandsRegistry";
import type { PredefinedCommandKey } from "./predefinedCommandsRegistry";
export type { ThemeMode } from "./themeBridge";
import type { ThemeMode } from "./themeBridge";
import type { Locale } from "./i18n/types";

export interface PredefinedCommandConfig {
  enabled: boolean;
  alias: string;
}

export interface CustomActionUiConfig {
  availableOnCLI: boolean;
  /** Favorite actions are listed first in the Custom Actions tab. */
  favorite: boolean;
  aliases: string[];
  /** Free-text group in the Custom Actions tab; absent = ungrouped. */
  group?: string;
}

export interface UiConfig {
  predefinedCommands: Record<PredefinedCommandKey, PredefinedCommandConfig>;
  customActions: Record<string, CustomActionUiConfig>;
}

export interface ActionStep {
  action: string;
  [key: string]: unknown;
}

export interface ActionConfig {
  steps?: ActionStep[];
  [key: string]: unknown;
}

export interface AppConfig {
  actionRunner: Record<string, ActionConfig>;
  scheduler?: Record<string, unknown>;
  ui: UiConfig;
  [key: string]: unknown;
}

export interface ProfileStatus {
  profilePath: string;
  blockPresent: boolean;
  currentUserExecutionPolicy: string | null;
  issues: ProfileIssue[];
  isHealthy: boolean;
}

export type ProfileIssueCode =
  | "profilePathUnresolved"
  | "profileDirectoryNotWritable"
  | "profileFileNotWritable"
  | "executionPolicyRestricted"
  | "managedBlockMissing";

export interface ProfileIssue {
  code: ProfileIssueCode;
  message: string;
  remediation: string;
}

export type ProfileSyncPhase = "checking" | "synced" | "outOfSync" | "pending" | "syncing" | "failed";

export interface ProfileSyncState {
  phase: ProfileSyncPhase;
  errorMessage: string | null;
  lastSyncedAt: string | null;
}

/** Sent by the main process whenever background $PROFILE sync changes state. */
export interface ProfileSyncEvent {
  state: ProfileSyncState;
  profileStatus: ProfileStatus | null;
}

export interface ScheduledTaskCommandMetadata {
  version: 1;
  kind: "customActionAlias" | "custom";
  alias?: string;
  actionName?: string;
  verbose?: boolean;
  actionArgs?: Record<string, string>;
}

/**
 * State of a script's task in Windows Task Scheduler (root folder only):
 * registered and enabled, registered but disabled there, not registered, or unknown (lookup failed).
 */
export type ScheduledTaskRegistrationStatus =
  | "registered"
  | "disabled"
  | "notRegistered"
  | "unknown";

export interface ScheduledTaskRecord {
  fileName: string;
  actionName: string;
  triggerTimes: string[];
  weekdays: string[];
  command: string;
  commandMetadata?: ScheduledTaskCommandMetadata;
  /** True when the task is registered in Task Scheduler (enabled or disabled there). */
  isEnabled: boolean;
  registrationStatus: ScheduledTaskRegistrationStatus;
  /** For a script that failed to parse: its `$TaskName`, when that line could still be read. */
  taskName?: string;
  parseError?: string;
  actionNameError?: string;
}

/** A task created by a ShellForge setup script that no script in scheduled-tasks/ refers to. */
export interface LeftoverScheduledTask {
  taskName: string;
  /** Task Scheduler state, e.g. "Ready", "Disabled", "Running". */
  state: string;
  command: string;
}

export interface ScheduledTasksOverview {
  tasks: ScheduledTaskRecord[];
  leftoverTasks: LeftoverScheduledTask[];
  /** Set when Task Scheduler could not be read; statuses are then "unknown". */
  registryError?: string;
}

export interface DeleteScheduledTaskOptions {
  /** Also remove the task from Windows Task Scheduler before deleting the script. */
  unregister: boolean;
}

export interface ScheduledTaskInput {
  originalFileName?: string;
  actionName: string;
  triggerTimes: string[];
  weekdays: string[];
  command: string;
  commandMetadata?: ScheduledTaskCommandMetadata;
}

export interface RunCustomActionInput {
  /** Made by the window; tags the output events and names the run for stop. */
  runId: string;
  actionName: string;
  args: Record<string, string>;
  /** Passes --verbose to the action runner. */
  verbose?: boolean;
}

export type RunCustomActionStatus = "success" | "failed" | "stopped";

/** Output arrives through output events, so the result only says how the run ended. */
export interface RunCustomActionResult {
  status: RunCustomActionStatus;
  exitCode: number | null;
}

export type RunOutputStream = "stdout" | "stderr";

export interface RunOutputChunk {
  stream: RunOutputStream;
  text: string;
}

export interface RunOutputEvent {
  runId: string;
  chunks: RunOutputChunk[];
}

export interface StepPathSegment {
  arrayKey: string;
  stepIndex: number;
}

/** Addresses any step in the nested step tree. */
export type StepPath = StepPathSegment[];

export interface ContextValidationWarning {
  stepPath: StepPath;
  fieldPath: string;
  variableName: string;
}

export interface ActionRuntimeVariableContext {
  availableVariables: string[];
  warnings: ContextValidationWarning[];
}

export interface ScheduledTaskPrivilegesStatus {
  isAdministrator: boolean;
}

/** Folders deletePath refuses, as written and as real paths (see commands/action-runner/pathSafety.js). */
export interface ProtectedDeletePaths {
  homeFolders: string[];
  systemFolders: string[];
}

export interface AppApi {
  /** process.platform of the app (e.g. "win32", "linux"). */
  platform: string;
  config: {
    read: () => Promise<AppConfig>;
    write: (config: AppConfig) => Promise<void>;
  };
  profile: {
    status: () => Promise<ProfileStatus>;
    syncState: () => Promise<ProfileSyncState>;
    syncNow: () => Promise<ProfileSyncState>;
    onSyncStateChanged: (callback: (event: ProfileSyncEvent) => void) => () => void;
    openFolder: () => Promise<void>;
  };
  scheduledTasks: {
    list: () => Promise<ScheduledTasksOverview>;
    save: (input: ScheduledTaskInput) => Promise<string>;
    delete: (fileName: string, options?: DeleteScheduledTaskOptions) => Promise<void>;
    removeLeftover: (taskName: string) => Promise<void>;
    toggle: (fileName: string, isEnabled: boolean) => Promise<void>;
    getPrivileges: () => Promise<ScheduledTaskPrivilegesStatus>;
  };
  customActions: {
    run: (input: RunCustomActionInput) => Promise<RunCustomActionResult>;
    stop: (runId: string) => Promise<boolean>;
    onOutput: (callback: (event: RunOutputEvent) => void) => () => void;
  };
  browserProfiles: {
    list: () => Promise<string[]>;
  };
  paths: {
    protectedDeleteTargets: () => Promise<ProtectedDeletePaths>;
  };
  theme: {
    set: (theme: ThemeMode) => Promise<void>;
  };
  locale: {
    sync: (locale: Locale) => Promise<void>;
    get: () => Promise<Locale>;
    onChanged: (callback: (locale: Locale) => void) => () => void;
  };
  app: {
    onNewCustomAction: (callback: () => void) => () => void;
    onNewScheduledTask: (callback: () => void) => () => void;
  };
}

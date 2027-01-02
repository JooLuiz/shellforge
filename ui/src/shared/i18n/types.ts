import type { ProfileIssueCode, ProfileSyncPhase } from "../types";

export type Locale = "en" | "pt-BR";

export interface ProfileIssueTranslation {
  message: string;
  remediation: string;
}

export interface AppTranslationDictionary {
  menu: {
    file: string;
    newCustomAction: string;
    newScheduledTask: string;
    quit: string;
    view: string;
    language: string;
    languageEnglish: string;
    languagePortuguese: string;
    help: string;
    website: string;
    github: string;
  };
  app: {
    brandTitle: string;
    loading: string;
    failedToLoadConfig: string;
    saving: string;
    searchPredefined: string;
    searchCustomActions: string;
    searchScheduledTasks: string;
    newAction: string;
    newSchedule: string;
    bridgeUnavailable: string;
    unknownLoadError: string;
    unknownSaveError: string;
    unknownScheduledTasksLoadError: string;
    regenerateProfileFailed: string;
  };
  tabs: {
    predefined: string;
    custom: string;
    scheduled: string;
    predefinedTitle: string;
    customTitle: string;
    scheduledTitle: string;
    predefinedDescription: string;
    customDescription: string;
    scheduledDescription: string;
  };
  profileHealth: {
    title: string;
    profilePathLabel: string;
    regenerateProfileBlock: string;
    openProfileFolder: string;
    issues: Record<ProfileIssueCode, ProfileIssueTranslation>;
  };
  profileSync: {
    statusLabel: string;
    phases: Record<ProfileSyncPhase, string>;
    syncNow: string;
    retry: string;
    failedTitle: string;
    failedConfigSaved: string;
  };
  footer: {
    copyright: string;
    themeLight: string;
    themeDark: string;
    themeToggleLabel: string;
  };
  predefinedCommands: {
    filtersToolbarLabel: string;
  };
  customActions: {
    noActions: string;
    noSearchResults: string;
    favoriteAdd: string;
    favoriteRemove: string;
    filters: {
      toolbarLabel: string;
      all: string;
      cliOnly: string;
      notCli: string;
    };
    groups: {
      ungrouped: string;
      fieldLabel: string;
      placeholder: string;
      expand: string;
      collapse: string;
      /** Count badge label; `{count}` is the number of actions. */
      count: string;
    };
  };
  scheduledTasks: {
    noSearchResults: string;
    privileges: {
      title: string;
      message: string;
      remediation: string;
      toggleError: string;
    };
    invalidActionName: string;
    toggleFailed: string;
    toggleRegistrationFailed: string;
    registration: {
      notRegistered: string;
      notRegisteredHint: string;
      disabled: string;
      disabledHint: string;
      unknown: string;
      unknownHint: string;
    };
    registryError: string;
    refresh: string;
    refreshing: string;
    unregisterOnDelete: {
      label: string;
      keepWarning: string;
      adminRequired: string;
      unknownStatus: string;
    };
    leftovers: {
      title: string;
      description: string;
      state: string;
      command: string;
      remove: string;
      adminRequired: string;
    };
    unregisterAdminRequired: string;
    unregisterStillRegistered: string;
  };
  deleteConfirm: {
    cancel: string;
    confirm: string;
    deleting: string;
    customAction: {
      title: string;
      description: string;
    };
    scheduledTask: {
      title: string;
      description: string;
    };
    leftoverScheduledTask: {
      title: string;
      description: string;
      confirm: string;
      deleting: string;
    };
  };
}

export type DeleteConfirmVariant = "customAction" | "scheduledTask" | "leftoverScheduledTask";

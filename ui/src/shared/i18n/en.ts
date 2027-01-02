import type { AppTranslationDictionary } from "./types";

export const enDictionary: AppTranslationDictionary = {
  menu: {
    file: "File",
    newCustomAction: "New Custom Action",
    newScheduledTask: "New Scheduled Task",
    quit: "Quit",
    view: "View",
    language: "Language",
    languageEnglish: "English",
    languagePortuguese: "Português (Brasil)",
    help: "Help",
    website: "ShellForge Website",
    github: "GitHub Repository",
  },
  app: {
    brandTitle: "ShellForge",
    loading: "Loading desktop manager...",
    failedToLoadConfig: "Failed to load config.",
    saving: "Saving...",
    searchPredefined: "Search predefined commands...",
    searchCustomActions: "Search custom actions...",
    searchScheduledTasks: "Search scheduled tasks...",
    newAction: "New Action",
    newSchedule: "New Schedule",
    bridgeUnavailable:
      "Desktop bridge unavailable (window.api). Restart the app after rebuilding the UI.",
    unknownLoadError: "Unknown load error",
    unknownSaveError: "Unknown save error",
    unknownScheduledTasksLoadError: "Unknown scheduled tasks load error",
    regenerateProfileFailed: "Unable to regenerate profile block.",
  },
  tabs: {
    predefined: "Pre-defined Commands",
    custom: "Custom Actions",
    scheduled: "Scheduled Tasks",
    predefinedTitle: "Pre-defined Commands",
    customTitle: "Custom Actions",
    scheduledTitle: "Scheduled Tasks",
    predefinedDescription:
      "List of pre-defined commands to help guarantee a better experience when using Windows in CLI.",
    customDescription: "List of configurable custom actions.",
    scheduledDescription: "List of tasks to be executed on pre-defined moments.",
  },
  profileHealth: {
    title: "PowerShell profile needs attention",
    profilePathLabel: "Profile path:",
    regenerateProfileBlock: "Regenerate profile block",
    openProfileFolder: "Open profile folder",
    issues: {
      profilePathUnresolved: {
        message: "Unable to resolve PowerShell profile path.",
        remediation:
          "Restart ShellForge. If the issue persists, open PowerShell once manually and confirm that $PROFILE.CurrentUserCurrentHost resolves to a valid path.",
      },
      profileDirectoryNotWritable: {
        message: "ShellForge cannot write to the profile folder.",
        remediation:
          "Fix folder permissions, disable read-only on the folder, or resolve OneDrive/sync restrictions on your Documents folder.",
      },
      profileFileNotWritable: {
        message: "ShellForge cannot update your PowerShell profile file.",
        remediation:
          "Remove the read-only flag on the profile file or adjust file permissions so your user account can edit it.",
      },
      executionPolicyRestricted: {
        message:
          "PowerShell execution policy for CurrentUser is restricted, which can block profile scripts.",
        remediation:
          "Run in PowerShell: Set-ExecutionPolicy -Scope CurrentUser RemoteSigned. This allows local profile scripts (including ShellForge aliases) to load.",
      },
      managedBlockMissing: {
        message: "The ShellForge managed block is missing from your PowerShell profile.",
        remediation:
          "Click Regenerate profile block below to write the ShellForge block to your profile.",
      },
    },
  },
  profileSync: {
    statusLabel: "PowerShell profile sync status",
    phases: {
      checking: "Checking profile…",
      synced: "Profile synced",
      outOfSync: "Profile out of sync",
      pending: "Profile sync pending",
      syncing: "Syncing profile…",
      failed: "Profile sync failed",
    },
    syncNow: "Sync now",
    retry: "Retry",
    failedTitle: "PowerShell profile sync failed",
    failedConfigSaved:
      "Your changes are saved in ShellForge, but the aliases in your PowerShell profile were not updated. Fix the issue and retry.",
  },
  footer: {
    copyright: "© 2024–2026 ShellForge. All rights reserved. Developed by Joao Luiz de Castro",
    themeLight: "Light",
    themeDark: "Dark",
    themeToggleLabel: "Toggle theme",
  },
  predefinedCommands: {
    filtersToolbarLabel: "Predefined command filters",
  },
  customActions: {
    noActions: 'No custom actions yet. Use "New Action" to create one.',
    noSearchResults: "No custom actions match the current search or filter.",
    favoriteAdd: "Add to favorites",
    favoriteRemove: "Remove from favorites",
    filters: {
      toolbarLabel: "Custom action filters",
      all: "All",
      cliOnly: "Available on CLI",
      notCli: "Not on CLI",
    },
    groups: {
      ungrouped: "Ungrouped",
      fieldLabel: "Group",
      placeholder: "No group",
      expand: "Expand group",
      collapse: "Collapse group",
      count: "Actions: {count}",
    },
  },
  scheduledTasks: {
    noSearchResults: "No scheduled tasks match the current search.",
    privileges: {
      title: "Administrator privileges required",
      message:
        "ShellForge cannot enable or disable Windows scheduled tasks while running without administrator privileges.",
      remediation:
        "Close ShellForge, then right-click the app shortcut or executable and select Run as administrator.",
      toggleError:
        "Administrator privileges are required to enable or disable Windows scheduled tasks. Restart ShellForge as administrator.",
    },
    invalidActionName:
      "Task name must use only ASCII letters, numbers, spaces, hyphens, and underscores.",
    toggleFailed: "Failed to update the scheduled task. Check the task name and try again.",
    toggleRegistrationFailed:
      "The Windows scheduled task was not registered. Rename the task to use ASCII characters only and try again.",
    registration: {
      notRegistered: "Not registered",
      notRegisteredHint:
        "This task is not in Windows Task Scheduler, so it doesn't run. Turn it on to register it.",
      disabled: "Disabled in Task Scheduler",
      disabledHint:
        "The task is registered but turned off in Windows Task Scheduler, so it doesn't run. Turn it off and on again here to register it enabled.",
      unknown: "Status unknown",
      unknownHint: "ShellForge couldn't check this task in Windows Task Scheduler.",
    },
    registryError:
      "Couldn't read Windows Task Scheduler, so registration states are unknown. Use Refresh to try again.",
    refresh: "Refresh",
    refreshing: "Refreshing...",
    unregisterOnDelete: {
      label: "Also remove it from Windows Task Scheduler",
      keepWarning:
        "If you only delete the script, the Windows task keeps running and is listed under Windows tasks without a ShellForge script.",
      adminRequired:
        "Run ShellForge as administrator to remove it from Task Scheduler. Deleting only the script leaves the Windows task running.",
      unknownStatus:
        "Couldn't check Task Scheduler. If this task is registered there, it will be removed too.",
    },
    leftovers: {
      title: "Windows tasks without a ShellForge script",
      description:
        "These tasks were registered by a ShellForge setup script that no longer exists. They still run on their schedule.",
      state: "State: {state}",
      command: "Command:",
      remove: "Remove from Task Scheduler",
      adminRequired: "Run ShellForge as administrator to remove these tasks.",
    },
    unregisterAdminRequired:
      "Administrator privileges are required to remove Windows scheduled tasks. Restart ShellForge as administrator.",
    unregisterStillRegistered:
      "The task is still registered in Windows Task Scheduler. Check that ShellForge runs as administrator and try again.",
  },
  deleteConfirm: {
    cancel: "Cancel",
    confirm: "Delete",
    deleting: "Deleting...",
    customAction: {
      title: "Delete action {itemName}?",
      description: "This permanently removes the action from your config. This cannot be undone.",
    },
    scheduledTask: {
      title: "Delete scheduled task {itemName}?",
      description: "This permanently removes the scheduled task file. This cannot be undone.",
    },
    leftoverScheduledTask: {
      title: "Remove Windows task {itemName}?",
      description:
        "This unregisters the task from Windows Task Scheduler, so it stops running. This cannot be undone.",
      confirm: "Remove",
      deleting: "Removing...",
    },
  },
};

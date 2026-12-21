export const SCHEDULED_TASK_REGISTRATION_FAILED_ERROR =
  "The Windows scheduled task was not registered. Check the task name and try again.";

export const SCHEDULED_TASK_SUCCESS_SNIPPET = "[SUCCESS] - Scheduled task";

export const SCHEDULED_TASK_REGISTRATION_SCRIPT_ERROR_SNIPPET =
  "[ERROR] - Failed to create the scheduled task.";

export const SCHEDULED_TASK_ADMIN_REQUIRED_SNIPPET =
  "This script must be run as Administrator";

export const SCHEDULED_TASK_ADMIN_REQUIRED_ERROR =
  "Administrator privileges are required to enable or disable Windows scheduled tasks. Restart ShellForge by right-clicking the app and selecting Run as administrator.";

export const SCHEDULED_TASK_UNREGISTER_ADMIN_REQUIRED_ERROR =
  "Administrator privileges are required to remove Windows scheduled tasks. Restart ShellForge by right-clicking the app and selecting Run as administrator.";

export const SCHEDULED_TASK_STILL_REGISTERED_ERROR =
  "The Windows scheduled task is still registered after trying to remove it.";

export const SCHEDULED_TASK_REGISTRY_UNAVAILABLE_ERROR = "Could not read Windows Task Scheduler.";

export const SCHEDULED_TASK_LEFTOVER_NOT_FOUND_ERROR =
  "The Windows scheduled task no longer exists or was not created by a ShellForge setup script.";

export const SCHEDULED_TASK_LEFTOVER_HAS_SCRIPT_ERROR =
  "The Windows scheduled task now has a ShellForge script. Remove it from its row instead.";

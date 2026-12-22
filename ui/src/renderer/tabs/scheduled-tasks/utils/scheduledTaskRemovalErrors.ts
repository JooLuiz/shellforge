import {
  SCHEDULED_TASK_STILL_REGISTERED_ERROR,
  SCHEDULED_TASK_UNREGISTER_ADMIN_REQUIRED_ERROR,
} from "../../../../shared/scheduledTaskMessages";

export interface ScheduledTaskRemovalErrorMessages {
  adminRequiredMessage: string;
  stillRegisteredMessage: string;
}

/** Translates known errors from deleting with unregister or removing a leftover task. */
export function mapScheduledTaskRemovalErrorMessage(
  errorMessage: string,
  messages: ScheduledTaskRemovalErrorMessages,
): string {
  if (errorMessage.includes(SCHEDULED_TASK_UNREGISTER_ADMIN_REQUIRED_ERROR)) {
    return messages.adminRequiredMessage;
  }

  if (errorMessage.includes(SCHEDULED_TASK_STILL_REGISTERED_ERROR)) {
    return messages.stillRegisteredMessage;
  }

  return errorMessage;
}

import type { ScheduledTaskRegistrationStatus } from "./types";

/** True when the task exists in Task Scheduler, whether enabled or disabled there. */
export function isRegisteredStatus(status: ScheduledTaskRegistrationStatus): boolean {
  return status === "registered" || status === "disabled";
}

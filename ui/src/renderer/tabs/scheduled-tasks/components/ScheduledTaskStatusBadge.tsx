import type { ScheduledTaskRegistrationStatus } from "../../../../shared/types";
import { useTranslation } from "../../../i18n";

interface ScheduledTaskStatusBadgeProps {
  status: ScheduledTaskRegistrationStatus;
}

/** Shows when a task won't run as scheduled. A normally registered task shows nothing. */
export function ScheduledTaskStatusBadge({ status }: ScheduledTaskStatusBadgeProps): JSX.Element | null {
  const { t } = useTranslation();
  const copy = t.scheduledTasks.registration;

  if (status === "registered") {
    return null;
  }

  const { label, hint } =
    status === "disabled"
      ? { label: copy.disabled, hint: copy.disabledHint }
      : status === "notRegistered"
        ? { label: copy.notRegistered, hint: copy.notRegisteredHint }
        : { label: copy.unknown, hint: copy.unknownHint };

  return (
    <span
      className={`scheduled-task-status-badge scheduled-task-status-badge--${status}`}
      title={hint}
      role="status"
    >
      {label}
    </span>
  );
}

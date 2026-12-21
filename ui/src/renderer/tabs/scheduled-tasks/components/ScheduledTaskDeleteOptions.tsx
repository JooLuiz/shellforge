import { useTranslation } from "../../../i18n";

interface ScheduledTaskDeleteOptionsProps {
  canManageTasks: boolean;
  isDeleting: boolean;
  onUnregisterChange: (unregister: boolean) => void;
  statusUnknown?: boolean;
  unregister: boolean;
}

/** Asks, in the delete confirmation, whether to also remove the task from Task Scheduler. */
export function ScheduledTaskDeleteOptions({
  canManageTasks,
  isDeleting,
  onUnregisterChange,
  statusUnknown = false,
  unregister,
}: ScheduledTaskDeleteOptionsProps): JSX.Element {
  const { t } = useTranslation();
  const copy = t.scheduledTasks.unregisterOnDelete;

  return (
    <div className="scheduled-task-delete-options">
      <label className="inline-field scheduled-task-delete-option">
        <input
          type="checkbox"
          checked={canManageTasks && unregister}
          disabled={!canManageTasks || isDeleting}
          onChange={(event) => onUnregisterChange(event.target.checked)}
        />
        <span>{copy.label}</span>
      </label>
      {statusUnknown ? <p className="scheduled-task-delete-note">{copy.unknownStatus}</p> : null}
      {!canManageTasks ? (
        <div className="warning-box">{copy.adminRequired}</div>
      ) : !unregister ? (
        <div className="warning-box">{copy.keepWarning}</div>
      ) : null}
    </div>
  );
}

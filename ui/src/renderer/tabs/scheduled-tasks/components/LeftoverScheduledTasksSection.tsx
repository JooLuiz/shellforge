import { formatMessage } from "../../../../shared/i18n";
import type { LeftoverScheduledTask } from "../../../../shared/types";
import { useTranslation } from "../../../i18n";

interface LeftoverScheduledTasksSectionProps {
  canManageTasks: boolean;
  leftoverTasks: LeftoverScheduledTask[];
  onRequestRemove: (taskName: string) => void;
}

/** Windows tasks made by a ShellForge setup script that no longer exists; they still run. */
export function LeftoverScheduledTasksSection({
  canManageTasks,
  leftoverTasks,
  onRequestRemove,
}: LeftoverScheduledTasksSectionProps): JSX.Element | null {
  const { t } = useTranslation();
  const copy = t.scheduledTasks.leftovers;

  if (leftoverTasks.length === 0) {
    return null;
  }

  return (
    <section className="scheduled-leftovers" aria-label={copy.title}>
      <h3 className="scheduled-leftovers-title">{copy.title}</h3>
      <p className="status-text">{copy.description}</p>
      {!canManageTasks ? <div className="warning-box">{copy.adminRequired}</div> : null}
      <ul className="scheduled-leftovers-list">
        {leftoverTasks.map((task) => (
          <li key={task.taskName} className="scheduled-leftover-row">
            <div className="scheduled-leftover-info">
              <strong className="scheduled-leftover-name">{task.taskName}</strong>
              <span className="status-text">{formatMessage(copy.state, { state: task.state })}</span>
              <span className="status-text">
                {copy.command} <code>{task.command}</code>
              </span>
            </div>
            <button
              type="button"
              className="button button-red"
              disabled={!canManageTasks}
              onClick={() => onRequestRemove(task.taskName)}
            >
              {copy.remove}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

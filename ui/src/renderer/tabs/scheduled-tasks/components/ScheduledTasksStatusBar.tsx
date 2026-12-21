import { useTranslation } from "../../../i18n";

interface ScheduledTasksStatusBarProps {
  isRefreshing: boolean;
  onRefresh: () => void;
  registryError?: string;
}

/** Refresh button, plus a warning when Windows Task Scheduler couldn't be read. */
export function ScheduledTasksStatusBar({
  isRefreshing,
  onRefresh,
  registryError,
}: ScheduledTasksStatusBarProps): JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="scheduled-tasks-status-bar">
      {registryError ? (
        <div className="warning-box scheduled-tasks-registry-error" role="alert">
          <p>{t.scheduledTasks.registryError}</p>
          <code>{registryError}</code>
        </div>
      ) : null}
      <button
        type="button"
        className="button button-ghost scheduled-tasks-refresh"
        onClick={onRefresh}
        disabled={isRefreshing}
      >
        {isRefreshing ? t.scheduledTasks.refreshing : t.scheduledTasks.refresh}
      </button>
    </div>
  );
}

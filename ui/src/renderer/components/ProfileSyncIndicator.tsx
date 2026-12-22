import type { ProfileSyncState } from "../../shared/types";
import { useTranslation } from "../i18n";

interface ProfileSyncIndicatorProps {
  syncState: ProfileSyncState;
  /** Disables the action while a sync is queued, running or requested. */
  isBusy: boolean;
  onSyncNow: () => Promise<void>;
}

/** Non-blocking pill showing where the background $PROFILE sync stands. */
export function ProfileSyncIndicator({
  syncState,
  isBusy,
  onSyncNow,
}: ProfileSyncIndicatorProps): JSX.Element {
  const { t } = useTranslation();
  const { phase } = syncState;
  const actionLabel =
    phase === "failed" ? t.profileSync.retry : phase === "outOfSync" ? t.profileSync.syncNow : null;

  return (
    <div
      className={`profile-sync-chip profile-sync-chip-${phase}`}
      role="status"
      aria-label={t.profileSync.statusLabel}
      title={syncState.errorMessage ?? undefined}
    >
      <span className="profile-sync-chip-dot" aria-hidden="true" />
      <span>{t.profileSync.phases[phase]}</span>
      {actionLabel ? (
        <button
          type="button"
          className="profile-sync-chip-action"
          disabled={isBusy}
          onClick={() => void onSyncNow()}
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

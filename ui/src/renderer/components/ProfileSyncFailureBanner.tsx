import type { ProfileSyncState } from "../../shared/types";
import { useTranslation } from "../i18n";

interface ProfileSyncFailureBannerProps {
  syncState: ProfileSyncState;
  /** Disables Retry while a sync is queued, running or requested. */
  isBusy: boolean;
  onRetry: () => Promise<void>;
}

/** Shown when the background $PROFILE write failed; config is already saved, so only sync is retried. */
export function ProfileSyncFailureBanner({
  syncState,
  isBusy,
  onRetry,
}: ProfileSyncFailureBannerProps): JSX.Element | null {
  const { t } = useTranslation();

  if (syncState.phase !== "failed") {
    return null;
  }

  return (
    <div className="profile-health-banner warning-box" role="alert">
      <strong>{t.profileSync.failedTitle}</strong>
      <p className="profile-health-banner-remediation">{t.profileSync.failedConfigSaved}</p>
      {syncState.errorMessage ? (
        <p className="profile-health-banner-path">
          <code>{syncState.errorMessage}</code>
        </p>
      ) : null}
      <div className="profile-health-banner-actions">
        <button
          type="button"
          className="button button-teal"
          disabled={isBusy}
          onClick={() => void onRetry()}
        >
          {t.profileSync.retry}
        </button>
      </div>
    </div>
  );
}

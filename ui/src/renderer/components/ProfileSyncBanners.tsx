import type { UseProfileSyncResult } from "../hooks/useProfileSync";
import { ProfileHealthBanner } from "./ProfileHealthBanner";
import { ProfileSyncFailureBanner } from "./ProfileSyncFailureBanner";

interface ProfileSyncBannersProps {
  profileSync: UseProfileSyncResult;
  onOpenFolder: () => Promise<void>;
}

/** The $PROFILE sync banners: request error, failed sync and profile health. */
export function ProfileSyncBanners({ profileSync, onOpenFolder }: ProfileSyncBannersProps): JSX.Element {
  return (
    <>
      {profileSync.syncRequestError ? (
        <div className="error-banner">{profileSync.syncRequestError}</div>
      ) : null}

      <ProfileSyncFailureBanner
        syncState={profileSync.syncState}
        isBusy={profileSync.isSyncBusy}
        onRetry={profileSync.syncNow}
      />

      {profileSync.profileStatus ? (
        <ProfileHealthBanner
          profileStatus={profileSync.profileStatus}
          isSyncing={profileSync.isSyncBusy}
          onRegenerate={profileSync.syncNow}
          onOpenFolder={onOpenFolder}
        />
      ) : null}
    </>
  );
}

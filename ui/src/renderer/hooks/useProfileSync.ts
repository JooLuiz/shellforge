import { useCallback, useEffect, useState } from "react";
import type { ProfileStatus, ProfileSyncState } from "../../shared/types";

const INITIAL_SYNC_STATE: ProfileSyncState = {
  phase: "checking",
  errorMessage: null,
  lastSyncedAt: null,
};

interface UseProfileSyncInput {
  /** Fallback when the initial status/state fetch fails without a message. */
  unknownLoadErrorMessage: string;
  /** Fallback when a manual sync request fails without a message. */
  unknownSyncErrorMessage: string;
  /** False: no listener and no IPC call (platforms without $PROFILE). Default true. */
  enabled?: boolean;
}

export interface UseProfileSyncResult {
  profileStatus: ProfileStatus | null;
  syncState: ProfileSyncState;
  /** True while a write is queued or running, or a manual sync request is in flight. */
  isSyncBusy: boolean;
  /** Error from talking to the main process (not a failed sync; that is in syncState). */
  syncRequestError: string | null;
  syncNow: () => Promise<void>;
}

function toMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/** Background $PROFILE sync state pushed by the main process, plus a manual sync trigger. */
export function useProfileSync({
  unknownLoadErrorMessage,
  unknownSyncErrorMessage,
  enabled = true,
}: UseProfileSyncInput): UseProfileSyncResult {
  const [profileStatus, setProfileStatus] = useState<ProfileStatus | null>(null);
  const [syncState, setSyncState] = useState<ProfileSyncState>(INITIAL_SYNC_STATE);
  const [syncRequestError, setSyncRequestError] = useState<string | null>(null);
  const [isSyncRequestInFlight, setIsSyncRequestInFlight] = useState(false);

  useEffect(() => {
    const profileApi = window.api?.profile;
    if (!enabled || !profileApi) {
      return;
    }

    let isMounted = true;
    // Events are newer than the initial fetch; never let the fetch overwrite them.
    let hasEventState = false;
    let hasEventStatus = false;

    const unsubscribe = profileApi.onSyncStateChanged((event) => {
      hasEventState = true;
      setSyncState(event.state);
      if (event.profileStatus) {
        hasEventStatus = true;
        setProfileStatus(event.profileStatus);
      }
    });

    void Promise.all([profileApi.status(), profileApi.syncState()]).then(
      ([initialStatus, initialState]) => {
        if (!isMounted) {
          return;
        }
        if (!hasEventStatus) {
          setProfileStatus(initialStatus);
        }
        if (!hasEventState) {
          setSyncState(initialState);
        }
      },
      (error: unknown) => {
        if (isMounted) {
          setSyncRequestError(toMessage(error, unknownLoadErrorMessage));
        }
      },
    );

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [enabled, unknownLoadErrorMessage]);

  const syncNow = useCallback(async (): Promise<void> => {
    setSyncRequestError(null);
    setIsSyncRequestInFlight(true);
    try {
      const nextState = await window.api.profile.syncNow();
      setSyncState(nextState);
    } catch (error) {
      setSyncRequestError(toMessage(error, unknownSyncErrorMessage));
    } finally {
      setIsSyncRequestInFlight(false);
    }
  }, [unknownSyncErrorMessage]);

  return {
    profileStatus,
    syncState,
    isSyncBusy:
      isSyncRequestInFlight || syncState.phase === "pending" || syncState.phase === "syncing",
    syncRequestError,
    syncNow,
  };
}

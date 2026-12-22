import { app } from "electron";
import path from "node:path";
import type { AppConfig, ProfileStatus, ProfileSyncEvent } from "../../shared/types";
import { readConfig } from "./configService";
import { checkProfileInSync, regenerateProfileManagedBlock } from "./profileBlock";
import { getProfileHealthStatus } from "./profileHealth";
import { clearProfilePathCache } from "./profilePath";
import { createSyncOwedMarker, type SyncOwedMarker } from "./profileSyncMarker";
import {
  createProfileSyncQueue,
  type ProfileSyncQueue,
  type ProfileSyncTimers,
} from "./profileSyncQueue";

export const INTERRUPTED_SYNC_MESSAGE =
  "The last profile update did not finish before ShellForge closed. Retry to apply your saved changes.";

const SYNC_OWED_MARKER_FILE_NAME = "profile-sync-pending";

export interface ProfileSyncServiceDeps {
  readConfig: () => AppConfig;
  regenerate: (config: AppConfig) => Promise<void>;
  checkInSync: (config: AppConfig) => Promise<boolean>;
  getHealthStatus: () => Promise<ProfileStatus>;
  clearPathCache: () => void;
  broadcast: (event: ProfileSyncEvent) => void;
  marker: SyncOwedMarker;
  timers?: ProfileSyncTimers;
}

/** Phases that end a run or a check; only these refresh the profile health status. */
const SETTLED_PHASES = new Set(["synced", "outOfSync", "failed"]);

export function createProfileSyncService(deps: ProfileSyncServiceDeps): ProfileSyncQueue {
  let healthCheckSequence = 0;
  let lastSentHealthSequence = 0;

  const refreshHealthStatus = (): void => {
    healthCheckSequence += 1;
    const sequence = healthCheckSequence;
    deps.getHealthStatus().then(
      (profileStatus) => {
        // Checks can finish out of order; never let an older one replace a newer status.
        if (sequence <= lastSentHealthSequence) {
          return;
        }
        lastSentHealthSequence = sequence;
        deps.broadcast({ state: queue.getState(), profileStatus });
      },
      () => {
        // The state was already sent; the banner keeps its last known status.
      },
    );
  };

  const queue: ProfileSyncQueue = createProfileSyncQueue({
    runSync: async () => {
      try {
        await deps.regenerate(deps.readConfig());
      } catch (error) {
        deps.clearPathCache();
        throw error;
      }
    },
    checkInSync: async () => {
      const isInSync = await deps.checkInSync(deps.readConfig());
      if (isInSync) {
        deps.marker.clear();
        return true;
      }
      if (deps.marker.isSet()) {
        throw new Error(INTERRUPTED_SYNC_MESSAGE);
      }
      return false;
    },
    onStateChange: (state) => {
      if (state.phase === "synced") {
        deps.marker.clear();
      }
      // Send the state right away; the health status follows when its check finishes.
      deps.broadcast({ state, profileStatus: null });
      if (SETTLED_PHASES.has(state.phase)) {
        refreshHealthStatus();
      }
    },
    timers: deps.timers,
  });

  return {
    ...queue,
    schedule: () => {
      deps.marker.mark();
      queue.schedule();
    },
  };
}

let broadcaster: (event: ProfileSyncEvent) => void = () => {};
let sharedService: ProfileSyncQueue | null = null;

export function setProfileSyncBroadcaster(nextBroadcaster: (event: ProfileSyncEvent) => void): void {
  broadcaster = nextBroadcaster;
}

/** The app-wide profile sync worker. */
export function getProfileSyncService(): ProfileSyncQueue {
  if (!sharedService) {
    sharedService = createProfileSyncService({
      readConfig,
      regenerate: regenerateProfileManagedBlock,
      checkInSync: checkProfileInSync,
      getHealthStatus: getProfileHealthStatus,
      clearPathCache: clearProfilePathCache,
      broadcast: (event) => broadcaster(event),
      marker: createSyncOwedMarker(() =>
        path.join(app.getPath("userData"), SYNC_OWED_MARKER_FILE_NAME),
      ),
    });
  }
  return sharedService;
}

import { isWindowsPlatform } from "../shared/platform";
import type { ProfileSyncQueue } from "./services/profileSyncQueue";
import { getProfileSyncService } from "./services/profileSyncService";

type ProfileSyncForQuit = Pick<ProfileSyncQueue, "hasPendingWork" | "flush">;

/** Compares $PROFILE with the saved config (Windows only; a mismatch is shown, never written). */
export function verifyProfileSyncIfSupported(
  platform: NodeJS.Platform = process.platform,
  getService: () => Pick<ProfileSyncQueue, "verify"> = getProfileSyncService,
): void {
  if (isWindowsPlatform(platform)) {
    void getService().verify();
  }
}

export interface BeforeQuitDeps {
  platform?: NodeJS.Platform;
  stopAllRuns: () => void;
  /** Lazy, so platforms without $PROFILE never create the sync service. */
  getProfileSync: () => ProfileSyncForQuit;
  quit: () => void;
  timeoutMs: number;
}

/**
 * The app's before-quit handler: stops actions started from Run Now (Windows doesn't end child
 * processes with their parent, and elsewhere the runner is a detached process group), then on
 * Windows writes a queued $PROFILE sync before quitting (bounded by `timeoutMs`).
 */
export function createBeforeQuitHandler({
  platform = process.platform,
  stopAllRuns,
  getProfileSync,
  quit,
  timeoutMs,
}: BeforeQuitDeps): (event: { preventDefault: () => void }) => void {
  let hasFlushedProfileSync = false;

  return (event) => {
    stopAllRuns();
    if (!isWindowsPlatform(platform)) {
      return;
    }

    const profileSync = getProfileSync();
    if (hasFlushedProfileSync || !profileSync.hasPendingWork()) {
      return;
    }
    event.preventDefault();
    hasFlushedProfileSync = true;
    const timeout = new Promise<void>((resolve) => setTimeout(resolve, timeoutMs));
    void Promise.race([profileSync.flush(), timeout]).finally(() => {
      quit();
    });
  };
}

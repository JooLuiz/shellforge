import type { ProfileSyncState } from "../../shared/types";

export const PROFILE_SYNC_DEBOUNCE_MS = 750;

export interface ProfileSyncTimers {
  setTimeout: (callback: () => void, delayMs: number) => unknown;
  clearTimeout: (handle: unknown) => void;
}

export interface ProfileSyncQueueOptions {
  /** Writes the managed block from the latest saved config. */
  runSync: () => Promise<void>;
  /** True when $PROFILE already matches the saved config. */
  checkInSync: () => Promise<boolean>;
  onStateChange: (state: ProfileSyncState) => void;
  debounceMs?: number;
  timers?: ProfileSyncTimers;
  now?: () => Date;
}

export interface ProfileSyncQueue {
  /** Queues a sync after the debounce; rapid calls collapse into one write. */
  schedule: () => void;
  /** Syncs right away (Retry / Regenerate) and resolves with the final state. */
  syncNow: () => Promise<ProfileSyncState>;
  /** Compares $PROFILE with the saved config while nothing is queued or running. */
  verify: () => Promise<ProfileSyncState>;
  /** Runs queued work now and waits for it (used on quit). */
  flush: () => Promise<void>;
  hasPendingWork: () => boolean;
  getState: () => ProfileSyncState;
}

const defaultTimers: ProfileSyncTimers = {
  setTimeout: (callback, delayMs) => setTimeout(callback, delayMs),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

const VERIFIABLE_PHASES = new Set<ProfileSyncState["phase"]>(["checking", "synced", "outOfSync"]);

function toErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * Single background worker for $PROFILE writes. Every run reads the latest saved config,
 * so a burst of saves ends in one write that reflects the last one.
 */
export function createProfileSyncQueue({
  runSync,
  checkInSync,
  onStateChange,
  debounceMs = PROFILE_SYNC_DEBOUNCE_MS,
  timers = defaultTimers,
  now = () => new Date(),
}: ProfileSyncQueueOptions): ProfileSyncQueue {
  let state: ProfileSyncState = { phase: "checking", errorMessage: null, lastSyncedAt: null };
  let timerHandle: unknown = null;
  let isRunning = false;
  let rerunRequested = false;
  let activeRun: Promise<void> | null = null;
  // Bumped by every queued save and every sync run, so a check that started before one of them
  // (and read an older config or $PROFILE) never overwrites the newer state.
  let activity = 0;

  const updateState = (patch: Partial<ProfileSyncState>): void => {
    const nextState = { ...state, ...patch };
    if (
      nextState.phase === state.phase &&
      nextState.errorMessage === state.errorMessage &&
      nextState.lastSyncedAt === state.lastSyncedAt
    ) {
      return;
    }
    state = nextState;
    onStateChange(state);
  };

  const clearTimer = (): void => {
    if (timerHandle !== null) {
      timers.clearTimeout(timerHandle);
      timerHandle = null;
    }
  };

  const isIdle = (): boolean => !isRunning && timerHandle === null;

  const runLoop = async (): Promise<void> => {
    isRunning = true;
    let failureMessage: string | null = null;
    do {
      activity += 1;
      rerunRequested = false;
      failureMessage = null;
      updateState({ phase: "syncing", errorMessage: null });
      try {
        await runSync();
      } catch (error) {
        failureMessage = toErrorMessage(error, "Unable to sync PowerShell profile.");
      }
    } while (rerunRequested);
    isRunning = false;
    activeRun = null;

    const lastSyncedAt = failureMessage === null ? now().toISOString() : state.lastSyncedAt;
    if (timerHandle !== null) {
      // Another save arrived during the run; its own write is already queued.
      updateState({ phase: "pending", errorMessage: null, lastSyncedAt });
    } else if (failureMessage !== null) {
      updateState({ phase: "failed", errorMessage: failureMessage });
    } else {
      updateState({ phase: "synced", errorMessage: null, lastSyncedAt });
    }
  };

  const drain = (): Promise<void> => {
    if (isRunning) {
      rerunRequested = true;
      return activeRun ?? Promise.resolve();
    }
    const run = runLoop();
    if (isRunning) {
      activeRun = run;
    }
    return run;
  };

  const schedule = (): void => {
    activity += 1;
    clearTimer();
    timerHandle = timers.setTimeout(() => {
      timerHandle = null;
      void drain();
    }, debounceMs);
    if (!isRunning) {
      updateState({ phase: "pending", errorMessage: null });
    }
  };

  const syncNow = async (): Promise<ProfileSyncState> => {
    clearTimer();
    await drain();
    return state;
  };

  const verify = async (): Promise<ProfileSyncState> => {
    if (!isIdle() || !VERIFIABLE_PHASES.has(state.phase)) {
      return state;
    }
    const startedAt = activity;
    const isStillCurrent = (): boolean => isIdle() && activity === startedAt;
    try {
      const isInSync = await checkInSync();
      if (isStillCurrent()) {
        updateState({ phase: isInSync ? "synced" : "outOfSync", errorMessage: null });
      }
    } catch (error) {
      if (isStillCurrent()) {
        updateState({
          phase: "failed",
          errorMessage: toErrorMessage(error, "Unable to check PowerShell profile."),
        });
      }
    }
    return state;
  };

  const flush = async (): Promise<void> => {
    if (timerHandle !== null) {
      clearTimer();
      await drain();
      return;
    }
    if (activeRun) {
      await activeRun;
    }
  };

  return {
    schedule,
    syncNow,
    verify,
    flush,
    hasPendingWork: () => !isIdle(),
    getState: () => state,
  };
}

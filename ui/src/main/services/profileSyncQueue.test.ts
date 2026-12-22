import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createProfileSyncQueue, PROFILE_SYNC_DEBOUNCE_MS } from "./profileSyncQueue";
import { createDeferred, FIXED_NOW, setupQueue as setup } from "./profileSyncQueue.test.helpers";

describe("profileSyncQueue", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts in checking and coalesces rapid schedules into one write", async () => {
    const { queue, runSync, phases } = setup();
    expect(queue.getState().phase).toBe("checking");

    for (let index = 0; index < 5; index += 1) {
      queue.schedule();
      await vi.advanceTimersByTimeAsync(PROFILE_SYNC_DEBOUNCE_MS - 100);
    }
    expect(runSync).not.toHaveBeenCalled();
    expect(queue.getState().phase).toBe("pending");
    expect(queue.hasPendingWork()).toBe(true);

    await vi.advanceTimersByTimeAsync(PROFILE_SYNC_DEBOUNCE_MS);
    expect(runSync).toHaveBeenCalledTimes(1);
    expect(queue.getState()).toEqual({
      phase: "synced",
      errorMessage: null,
      lastSyncedAt: FIXED_NOW.toISOString(),
    });
    expect(phases()).toEqual(["pending", "syncing", "synced"]);
    expect(queue.hasPendingWork()).toBe(false);
  });

  it("reruns once when the debounce fires again during a running sync", async () => {
    const firstRun = createDeferred();
    let callCount = 0;
    const { queue, runSync, phases } = setup({
      runSync: () => {
        callCount += 1;
        return callCount === 1 ? firstRun.promise : Promise.resolve();
      },
    });

    queue.schedule();
    await vi.advanceTimersByTimeAsync(PROFILE_SYNC_DEBOUNCE_MS);
    expect(queue.getState().phase).toBe("syncing");

    queue.schedule();
    queue.schedule();
    expect(queue.getState().phase).toBe("syncing");
    await vi.advanceTimersByTimeAsync(PROFILE_SYNC_DEBOUNCE_MS);

    firstRun.resolve();
    await vi.runAllTimersAsync();
    expect(runSync).toHaveBeenCalledTimes(2);
    expect(phases()).toEqual(["pending", "syncing", "synced"]);
  });

  it("reports pending when a save arrives during a run and its timer has not fired yet", async () => {
    const firstRun = createDeferred();
    const { queue, runSync } = setup({ runSync: () => firstRun.promise });

    void queue.syncNow();
    queue.schedule();
    firstRun.resolve();
    await vi.advanceTimersByTimeAsync(0);

    expect(queue.getState().phase).toBe("pending");
    expect(queue.getState().lastSyncedAt).toBe(FIXED_NOW.toISOString());
    expect(runSync).toHaveBeenCalledTimes(1);
  });

  it("sets failed with the error message and recovers on syncNow", async () => {
    let shouldFail = true;
    const { queue } = setup({
      runSync: async () => {
        if (shouldFail) {
          throw new Error("EBUSY: profile is locked");
        }
      },
    });

    queue.schedule();
    await vi.advanceTimersByTimeAsync(PROFILE_SYNC_DEBOUNCE_MS);
    expect(queue.getState()).toEqual({
      phase: "failed",
      errorMessage: "EBUSY: profile is locked",
      lastSyncedAt: null,
    });

    shouldFail = false;
    const finalState = await queue.syncNow();
    expect(finalState.phase).toBe("synced");
    expect(finalState.errorMessage).toBeNull();
  });

  it("uses a fallback message for errors without one", async () => {
    const { queue } = setup({
      runSync: () => Promise.reject("boom"),
    });

    const finalState = await queue.syncNow();
    expect(finalState.errorMessage).toBe("Unable to sync PowerShell profile.");
  });

  it("handles a runSync that throws synchronously", async () => {
    const { queue } = setup({
      runSync: () => {
        throw new Error("sync throw");
      },
    });

    expect((await queue.syncNow()).phase).toBe("failed");
    expect(queue.hasPendingWork()).toBe(false);
    expect((await queue.syncNow()).errorMessage).toBe("sync throw");
  });

  it("syncNow skips the debounce and cancels the queued timer", async () => {
    const { queue, runSync } = setup();

    queue.schedule();
    await queue.syncNow();
    expect(runSync).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(PROFILE_SYNC_DEBOUNCE_MS * 2);
    expect(runSync).toHaveBeenCalledTimes(1);
  });

  it("syncNow during a run waits for one more run", async () => {
    const firstRun = createDeferred();
    let callCount = 0;
    const { queue, runSync } = setup({
      runSync: () => {
        callCount += 1;
        return callCount === 1 ? firstRun.promise : Promise.resolve();
      },
    });

    const firstSync = queue.syncNow();
    const secondSync = queue.syncNow();
    firstRun.resolve();

    await Promise.all([firstSync, secondSync]);
    expect(runSync).toHaveBeenCalledTimes(2);
    expect(queue.getState().phase).toBe("synced");
  });

  it("flush runs queued work now, waits for a running sync, and resolves when idle", async () => {
    const run = createDeferred();
    let callCount = 0;
    const { queue, runSync } = setup({
      runSync: () => {
        callCount += 1;
        return callCount === 2 ? run.promise : Promise.resolve();
      },
    });

    await queue.flush();
    expect(runSync).not.toHaveBeenCalled();

    queue.schedule();
    await queue.flush();
    expect(runSync).toHaveBeenCalledTimes(1);
    expect(queue.hasPendingWork()).toBe(false);

    void queue.syncNow();
    let isFlushed = false;
    const flushing = queue.flush().then(() => {
      isFlushed = true;
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(isFlushed).toBe(false);
    run.resolve();
    await flushing;
    expect(queue.getState().phase).toBe("synced");
  });

  it("does not notify when the state does not change", async () => {
    const { queue, states } = setup();

    queue.schedule();
    queue.schedule();
    expect(states).toHaveLength(1);
  });

  it("uses real timers and Date by default", async () => {
    vi.useRealTimers();
    const runSync = vi.fn(async () => {});
    const queue = createProfileSyncQueue({
      runSync,
      checkInSync: async () => true,
      onStateChange: () => {},
      debounceMs: 1,
    });

    queue.schedule();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(runSync).toHaveBeenCalledTimes(1);
    expect(typeof queue.getState().lastSyncedAt).toBe("string");
  });
});

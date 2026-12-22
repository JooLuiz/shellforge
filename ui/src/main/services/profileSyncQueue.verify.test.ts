import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PROFILE_SYNC_DEBOUNCE_MS } from "./profileSyncQueue";
import { createDeferred, setupQueue as setup } from "./profileSyncQueue.test.helpers";

describe("profileSyncQueue verify", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("verify reports synced or outOfSync while idle", async () => {
    let isInSync = false;
    const { queue } = setup({ checkInSync: async () => isInSync });

    expect((await queue.verify()).phase).toBe("outOfSync");
    isInSync = true;
    expect((await queue.verify()).phase).toBe("synced");
  });

  it("verify reports failed when the check throws", async () => {
    const { queue } = setup({
      checkInSync: async () => {
        throw new Error("path unresolved");
      },
    });

    expect(await queue.verify()).toEqual({
      phase: "failed",
      errorMessage: "path unresolved",
      lastSyncedAt: null,
    });

    const { queue: fallbackQueue } = setup({ checkInSync: () => Promise.reject(1) });
    expect((await fallbackQueue.verify()).errorMessage).toBe("Unable to check PowerShell profile.");
  });

  it("verify never overrides pending, syncing or failed", async () => {
    const run = createDeferred();
    const { queue, checkInSync } = setup({
      runSync: () => run.promise,
      checkInSync: async () => false,
    });

    queue.schedule();
    expect((await queue.verify()).phase).toBe("pending");

    await vi.advanceTimersByTimeAsync(PROFILE_SYNC_DEBOUNCE_MS);
    expect((await queue.verify()).phase).toBe("syncing");
    run.reject(new Error("locked"));
    await vi.advanceTimersByTimeAsync(0);

    expect((await queue.verify()).phase).toBe("failed");
    expect(checkInSync).not.toHaveBeenCalled();
  });

  it("verify ignores a result that lands after a save was queued", async () => {
    let resolveCheck!: (value: boolean) => void;
    const { queue } = setup({
      checkInSync: () =>
        new Promise<boolean>((resolve) => {
          resolveCheck = resolve;
        }),
    });

    const verifying = queue.verify();
    queue.schedule();
    resolveCheck(false);
    expect((await verifying).phase).toBe("pending");
  });

  it("verify ignores a result when a whole sync finished while it was checking", async () => {
    let resolveCheck!: (value: boolean) => void;
    const { queue, runSync } = setup({
      checkInSync: () =>
        new Promise<boolean>((resolve) => {
          resolveCheck = resolve;
        }),
    });

    const verifying = queue.verify();
    queue.schedule();
    await vi.advanceTimersByTimeAsync(PROFILE_SYNC_DEBOUNCE_MS);
    expect(runSync).toHaveBeenCalledTimes(1);
    expect(queue.getState().phase).toBe("synced");

    resolveCheck(false);
    expect((await verifying).phase).toBe("synced");
  });

  it("verify ignores a failed check that lands after a save was queued", async () => {
    let rejectCheck!: (error: unknown) => void;
    const { queue } = setup({
      checkInSync: () =>
        new Promise<boolean>((_resolve, reject) => {
          rejectCheck = reject;
        }),
    });

    const verifying = queue.verify();
    queue.schedule();
    rejectCheck(new Error("late"));
    expect((await verifying).phase).toBe("pending");
  });
});

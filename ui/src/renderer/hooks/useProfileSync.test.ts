/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProfileStatus, ProfileSyncEvent, ProfileSyncState } from "../../shared/types";
import { useProfileSync } from "./useProfileSync";

const PROFILE_STATUS: ProfileStatus = {
  profilePath: "C:/profile.ps1",
  blockPresent: true,
  currentUserExecutionPolicy: "RemoteSigned",
  issues: [],
  isHealthy: true,
};
const UNHEALTHY_STATUS: ProfileStatus = { ...PROFILE_STATUS, blockPresent: false, isHealthy: false };
const INPUT = { unknownLoadErrorMessage: "load failed", unknownSyncErrorMessage: "unknown" };
const SYNCED: ProfileSyncState = { phase: "synced", errorMessage: null, lastSyncedAt: null };

describe("useProfileSync", () => {
  let emit: (event: ProfileSyncEvent) => void = () => {};
  const unsubscribe = vi.fn();
  const status = vi.fn(async () => PROFILE_STATUS);
  const syncState = vi.fn(async () => SYNCED);
  const syncNow = vi.fn(async (): Promise<ProfileSyncState> => SYNCED);
  const onSyncStateChanged = vi.fn((callback: (event: ProfileSyncEvent) => void) => {
    emit = callback;
    return unsubscribe;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    status.mockImplementation(async () => PROFILE_STATUS);
    syncState.mockImplementation(async () => SYNCED);
    window.api = {
      profile: { status, syncState, syncNow, onSyncStateChanged },
    } as unknown as typeof window.api;
  });

  it("makes no profile IPC call and adds no listener when disabled", () => {
    const { result, unmount } = renderHook(() => useProfileSync({ ...INPUT, enabled: false }));

    expect(result.current.profileStatus).toBeNull();
    expect(status).not.toHaveBeenCalled();
    expect(syncState).not.toHaveBeenCalled();
    expect(onSyncStateChanged).not.toHaveBeenCalled();
    unmount();
    expect(unsubscribe).not.toHaveBeenCalled();
  });

  it("loads the initial status and state, then unsubscribes on unmount", async () => {
    const { result, unmount } = renderHook(() => useProfileSync(INPUT));

    expect(result.current.syncState.phase).toBe("checking");
    await waitFor(() => expect(result.current.syncState).toEqual(SYNCED));
    expect(result.current.profileStatus).toBe(PROFILE_STATUS);
    expect(result.current.isSyncBusy).toBe(false);

    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("applies pushed events and keeps the last profile status when an event has none", async () => {
    const { result } = renderHook(() => useProfileSync(INPUT));
    await waitFor(() => expect(result.current.profileStatus).toBe(PROFILE_STATUS));

    act(() => emit({ state: { ...SYNCED, phase: "syncing" }, profileStatus: null }));
    expect(result.current.syncState.phase).toBe("syncing");
    expect(result.current.isSyncBusy).toBe(true);
    expect(result.current.profileStatus).toBe(PROFILE_STATUS);

    act(() => emit({ state: SYNCED, profileStatus: UNHEALTHY_STATUS }));
    expect(result.current.profileStatus).toBe(UNHEALTHY_STATUS);
  });

  it("does not let the initial fetch overwrite a newer event", async () => {
    let resolveStatus!: (value: ProfileStatus) => void;
    status.mockImplementation(
      () =>
        new Promise<ProfileStatus>((resolve) => {
          resolveStatus = resolve;
        }),
    );
    const { result } = renderHook(() => useProfileSync(INPUT));

    act(() => emit({ state: { ...SYNCED, phase: "pending" }, profileStatus: UNHEALTHY_STATUS }));
    await act(async () => {
      resolveStatus(PROFILE_STATUS);
    });

    expect(result.current.syncState.phase).toBe("pending");
    expect(result.current.profileStatus).toBe(UNHEALTHY_STATUS);
  });

  it("reports an initial load error", async () => {
    status.mockImplementation(async () => {
      throw new Error("bridge down");
    });
    const { result } = renderHook(() => useProfileSync(INPUT));

    await waitFor(() => expect(result.current.syncRequestError).toBe("bridge down"));
  });

  it("uses the load-error fallback for a failed initial fetch", async () => {
    syncState.mockImplementation(() => Promise.reject("not an error"));
    const { result } = renderHook(() => useProfileSync(INPUT));

    await waitFor(() => expect(result.current.syncRequestError).toBe("load failed"));
  });

  it("is busy while a manual sync request is in flight", async () => {
    const { result } = renderHook(() => useProfileSync(INPUT));
    await waitFor(() => expect(result.current.syncState).toEqual(SYNCED));

    let resolveSync!: (state: ProfileSyncState) => void;
    syncNow.mockImplementationOnce(
      () =>
        new Promise<ProfileSyncState>((resolve) => {
          resolveSync = resolve;
        }),
    );
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.syncNow();
    });
    expect(result.current.isSyncBusy).toBe(true);

    await act(async () => {
      resolveSync(SYNCED);
      await pending;
    });
    expect(result.current.isSyncBusy).toBe(false);
  });

  it("ignores an initial fetch that resolves after unmount", async () => {
    let rejectStatus!: (error: unknown) => void;
    status.mockImplementation(
      () =>
        new Promise<ProfileStatus>((_resolve, reject) => {
          rejectStatus = reject;
        }),
    );
    const { result, unmount } = renderHook(() => useProfileSync(INPUT));
    unmount();
    await act(async () => {
      rejectStatus(new Error("late"));
    });

    expect(result.current.syncRequestError).toBeNull();
  });

  it("ignores a successful initial fetch that resolves after unmount", async () => {
    let resolveStatus!: (value: ProfileStatus) => void;
    status.mockImplementation(
      () =>
        new Promise<ProfileStatus>((resolve) => {
          resolveStatus = resolve;
        }),
    );
    const { result, unmount } = renderHook(() => useProfileSync(INPUT));
    unmount();
    await act(async () => {
      resolveStatus(UNHEALTHY_STATUS);
    });

    expect(result.current.profileStatus).toBeNull();
  });

  it("syncNow applies the final state and reports bridge errors with a fallback", async () => {
    const { result } = renderHook(() => useProfileSync(INPUT));
    await waitFor(() => expect(result.current.syncState).toEqual(SYNCED));

    const failed: ProfileSyncState = { phase: "failed", errorMessage: "locked", lastSyncedAt: null };
    syncNow.mockResolvedValueOnce(failed);
    await act(async () => {
      await result.current.syncNow();
    });
    expect(result.current.syncState).toEqual(failed);

    syncNow.mockRejectedValueOnce("not an error");
    await act(async () => {
      await result.current.syncNow();
    });
    expect(result.current.syncRequestError).toBe("unknown");
  });

  it("does nothing without the desktop bridge", () => {
    window.api = {} as typeof window.api;
    const { result } = renderHook(() => useProfileSync(INPUT));

    expect(result.current.profileStatus).toBeNull();
    expect(result.current.syncState.phase).toBe("checking");
  });
});

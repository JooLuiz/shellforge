import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { AppConfig, ProfileStatus, ProfileSyncEvent } from "../../shared/types";
import type { SyncOwedMarker } from "./profileSyncMarker";
import {
  createProfileSyncService,
  getProfileSyncService,
  INTERRUPTED_SYNC_MESSAGE,
  setProfileSyncBroadcaster,
} from "./profileSyncService";

// The shared service wires the real modules; mock them so no test can reach $PROFILE or config.json.
const realModuleMocks = vi.hoisted(() => ({
  userDataPath: "",
  readConfig: vi.fn(),
  regenerateProfileManagedBlock: vi.fn(async () => {}),
  checkProfileInSync: vi.fn(async () => true),
  getProfileHealthStatus: vi.fn(async () => null),
  clearProfilePathCache: vi.fn(),
}));

vi.mock("electron", () => ({ app: { getPath: () => realModuleMocks.userDataPath } }));
vi.mock("./configService", () => ({ readConfig: realModuleMocks.readConfig }));
vi.mock("./profileBlock", () => ({
  regenerateProfileManagedBlock: realModuleMocks.regenerateProfileManagedBlock,
  checkProfileInSync: realModuleMocks.checkProfileInSync,
}));
vi.mock("./profileHealth", () => ({ getProfileHealthStatus: realModuleMocks.getProfileHealthStatus }));
vi.mock("./profilePath", () => ({ clearProfilePathCache: realModuleMocks.clearProfilePathCache }));

const CONFIG = { actionRunner: {}, ui: {} } as unknown as AppConfig;
const PROFILE_STATUS: ProfileStatus = {
  profilePath: "C:/profile.ps1",
  blockPresent: true,
  currentUserExecutionPolicy: "RemoteSigned",
  issues: [],
  isHealthy: true,
};

function createMemoryMarker(initiallySet = false): SyncOwedMarker & { calls: string[] } {
  let isMarked = initiallySet;
  const calls: string[] = [];
  return {
    calls,
    mark: vi.fn(() => {
      calls.push("mark");
      isMarked = true;
    }),
    clear: vi.fn(() => {
      calls.push("clear");
      isMarked = false;
    }),
    isSet: () => isMarked,
  };
}

function setup(overrides: Partial<Parameters<typeof createProfileSyncService>[0]> = {}) {
  const events: ProfileSyncEvent[] = [];
  const marker = createMemoryMarker();
  const deps = {
    readConfig: vi.fn(() => CONFIG),
    regenerate: vi.fn(async () => {}),
    checkInSync: vi.fn(async () => true),
    getHealthStatus: vi.fn(async () => PROFILE_STATUS),
    clearPathCache: vi.fn(),
    broadcast: vi.fn((event: ProfileSyncEvent) => {
      events.push(event);
    }),
    marker,
    ...overrides,
  };
  const service = createProfileSyncService(deps);
  return { service, deps, events, marker };
}

describe("profileSyncService", () => {
  const tempUserData = fs.mkdtempSync(path.join(os.tmpdir(), "shellforge-sync-service-"));

  afterAll(() => {
    fs.rmSync(tempUserData, { recursive: true, force: true });
  });

  it("sends each state right away, then the health status for settled states", async () => {
    const { service, deps, events } = setup();

    await service.syncNow();
    await vi.waitFor(() => expect(events).toHaveLength(3));
    expect(events.slice(0, 2).map((event) => [event.state.phase, event.profileStatus])).toEqual([
      ["syncing", null],
      ["synced", null],
    ]);
    expect(events[2]).toEqual({
      state: expect.objectContaining({ phase: "synced" }),
      profileStatus: PROFILE_STATUS,
    });
    expect(deps.regenerate).toHaveBeenCalledWith(CONFIG);
    expect(deps.clearPathCache).not.toHaveBeenCalled();
  });

  it("clears the cached profile path when a sync fails", async () => {
    const { service, deps, events } = setup({
      regenerate: vi.fn(async () => {
        throw new Error("locked");
      }),
    });

    const finalState = await service.syncNow();

    expect(finalState.phase).toBe("failed");
    expect(deps.clearPathCache).toHaveBeenCalledTimes(1);
    expect(events[1]).toEqual({
      state: expect.objectContaining({ phase: "failed", errorMessage: "locked" }),
      profileStatus: null,
    });
  });

  it("verifies against the saved config", async () => {
    const { service, deps, events } = setup({ checkInSync: vi.fn(async () => false) });

    expect((await service.verify()).phase).toBe("outOfSync");
    expect(deps.checkInSync).toHaveBeenCalledWith(CONFIG);
    expect(events[0]).toEqual({ state: expect.objectContaining({ phase: "outOfSync" }), profileStatus: null });
  });

  it("sends nothing extra when the health check fails", async () => {
    const { service, deps, events } = setup({
      getHealthStatus: vi.fn(async () => {
        throw new Error("no powershell");
      }),
    });

    await service.verify();
    await vi.waitFor(() => expect(deps.getHealthStatus).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(events).toEqual([{ state: expect.objectContaining({ phase: "synced" }), profileStatus: null }]);
  });

  it("drops a health status that finishes after a newer one", async () => {
    const resolvers: Array<(status: ProfileStatus) => void> = [];
    const olderStatus: ProfileStatus = { ...PROFILE_STATUS, isHealthy: false, issues: [] };
    let isInSync = false;
    const { service, events } = setup({
      checkInSync: vi.fn(async () => isInSync),
      getHealthStatus: vi.fn(
        () =>
          new Promise<ProfileStatus>((resolve) => {
            resolvers.push(resolve);
          }),
      ),
    });

    await service.verify();
    isInSync = true;
    await service.verify();
    expect(resolvers).toHaveLength(2);

    resolvers[1](PROFILE_STATUS);
    await vi.waitFor(() => expect(events.some((event) => event.profileStatus)).toBe(true));
    resolvers[0](olderStatus);
    await new Promise((resolve) => setTimeout(resolve, 0));

    const statuses = events.filter((event) => event.profileStatus).map((event) => event.profileStatus);
    expect(statuses).toEqual([PROFILE_STATUS]);
  });

  it("marks a sync as owed on schedule and clears it once synced", async () => {
    const { service, marker } = setup();

    service.schedule();
    expect(marker.isSet()).toBe(true);
    expect(service.getState().phase).toBe("pending");

    await service.syncNow();
    expect(marker.calls).toEqual(["mark", "clear"]);
    expect(marker.isSet()).toBe(false);
  });

  it("keeps the owed marker when the sync fails", async () => {
    const { service, marker } = setup({ regenerate: vi.fn(() => Promise.reject(new Error("x"))) });

    service.schedule();
    await service.syncNow();
    expect(marker.isSet()).toBe(true);
  });

  it("reports an interrupted sync when an owed write never reached $PROFILE", async () => {
    const marker = createMemoryMarker(true);
    const { service, deps } = setup({ marker, checkInSync: vi.fn(async () => false) });

    expect(await service.verify()).toEqual({
      phase: "failed",
      errorMessage: INTERRUPTED_SYNC_MESSAGE,
      lastSyncedAt: null,
    });
    expect(deps.regenerate).not.toHaveBeenCalled();
    expect(marker.isSet()).toBe(true);
  });

  it("clears an owed marker when $PROFILE already matches", async () => {
    const marker = createMemoryMarker(true);
    const { service } = setup({ marker });

    expect((await service.verify()).phase).toBe("synced");
    expect(marker.isSet()).toBe(false);
  });

  it("shares one service wired to the profile modules, the broadcaster and a user-data marker", async () => {
    realModuleMocks.userDataPath = tempUserData;
    const markerPath = path.join(tempUserData, "profile-sync-pending");
    const broadcaster = vi.fn();
    setProfileSyncBroadcaster(broadcaster);
    const service = getProfileSyncService();
    expect(getProfileSyncService()).toBe(service);

    realModuleMocks.readConfig.mockReturnValue(CONFIG);
    service.schedule();
    expect(fs.existsSync(markerPath)).toBe(true);
    await service.syncNow();

    expect(realModuleMocks.regenerateProfileManagedBlock).toHaveBeenCalledWith(CONFIG);
    expect(fs.existsSync(markerPath)).toBe(false);
    expect(broadcaster).toHaveBeenCalledWith({
      state: expect.objectContaining({ phase: "synced" }),
      profileStatus: null,
    });
    expect(service.hasPendingWork()).toBe(false);
  });
});

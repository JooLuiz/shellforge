import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./services/profileSyncService", () => ({
  getProfileSyncService: vi.fn(),
}));

import { createBeforeQuitHandler, verifyProfileSyncIfSupported } from "./profileSyncLifecycle";

function createDeps(platform: NodeJS.Platform, profileSync: { hasPendingWork: () => boolean; flush: () => Promise<void> }) {
  return {
    platform,
    stopAllRuns: vi.fn(),
    getProfileSync: vi.fn(() => profileSync),
    quit: vi.fn(),
    timeoutMs: 5000,
  };
}

const createEvent = () => ({ preventDefault: vi.fn() });

describe("verifyProfileSyncIfSupported", () => {
  it("verifies $PROFILE only on Windows", () => {
    const verify = vi.fn(async () => ({}) as never);
    const getService = vi.fn(() => ({ verify }));

    verifyProfileSyncIfSupported("linux", getService);
    expect(getService).not.toHaveBeenCalled();

    verifyProfileSyncIfSupported("win32", getService);
    expect(verify).toHaveBeenCalledTimes(1);
  });
});

describe("createBeforeQuitHandler", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("only stops the runs on Linux", () => {
    const deps = createDeps("linux", { hasPendingWork: () => true, flush: vi.fn() });
    const event = createEvent();

    createBeforeQuitHandler(deps)(event);

    expect(deps.stopAllRuns).toHaveBeenCalledTimes(1);
    expect(deps.getProfileSync).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it("quits right away on Windows without pending sync work", () => {
    const deps = createDeps("win32", { hasPendingWork: () => false, flush: vi.fn() });
    const event = createEvent();

    createBeforeQuitHandler(deps)(event);

    expect(deps.stopAllRuns).toHaveBeenCalledTimes(1);
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it("flushes pending sync work on Windows before quitting, once", async () => {
    const flush = vi.fn(async () => undefined);
    const deps = createDeps("win32", { hasPendingWork: () => true, flush });
    const handler = createBeforeQuitHandler(deps);
    const event = createEvent();

    handler(event);
    await vi.waitFor(() => expect(deps.quit).toHaveBeenCalledTimes(1));
    handler(createEvent());

    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(flush).toHaveBeenCalledTimes(1);
    expect(deps.stopAllRuns).toHaveBeenCalledTimes(2);
  });

  it("quits after the timeout when the flush hangs", async () => {
    vi.useFakeTimers();
    const deps = createDeps("win32", { hasPendingWork: () => true, flush: () => new Promise<void>(() => undefined) });

    createBeforeQuitHandler(deps)(createEvent());
    expect(deps.quit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);

    expect(deps.quit).toHaveBeenCalledTimes(1);
  });
});

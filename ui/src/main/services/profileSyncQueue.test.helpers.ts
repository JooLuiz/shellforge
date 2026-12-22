import { vi } from "vitest";
import type { ProfileSyncState } from "../../shared/types";
import { createProfileSyncQueue } from "./profileSyncQueue";

interface Deferred {
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: unknown) => void;
}

export function createDeferred(): Deferred {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export const FIXED_NOW = new Date("2026-12-21T10:00:00.000Z");

export function setupQueue(overrides: { runSync?: () => Promise<void>; checkInSync?: () => Promise<boolean> } = {}) {
  const states: ProfileSyncState[] = [];
  const runSync = vi.fn(overrides.runSync ?? (async () => {}));
  const checkInSync = vi.fn(overrides.checkInSync ?? (async () => true));
  const queue = createProfileSyncQueue({
    runSync,
    checkInSync,
    onStateChange: (state) => states.push(state),
    now: () => FIXED_NOW,
  });
  const phases = () => states.map((state) => state.phase);
  return { queue, runSync, checkInSync, states, phases };
}

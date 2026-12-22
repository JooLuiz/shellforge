import { describe, expect, it } from "vitest";
import { isProfileSyncEvent, isProfileSyncState } from "./profileSyncEvent";

const STATE = { phase: "synced", errorMessage: null, lastSyncedAt: "2026-01-01T00:00:00.000Z" };
const PROFILE_STATUS = {
  profilePath: "C:/profile.ps1",
  blockPresent: true,
  currentUserExecutionPolicy: "RemoteSigned",
  issues: [],
  isHealthy: true,
};

describe("isProfileSyncState", () => {
  it("accepts every phase", () => {
    for (const phase of ["checking", "synced", "outOfSync", "pending", "syncing", "failed"]) {
      expect(isProfileSyncState({ phase, errorMessage: null, lastSyncedAt: null })).toBe(true);
    }
    expect(isProfileSyncState({ phase: "failed", errorMessage: "locked", lastSyncedAt: null })).toBe(true);
  });

  it("rejects malformed states", () => {
    expect(isProfileSyncState(null)).toBe(false);
    expect(isProfileSyncState({ ...STATE, phase: "other" })).toBe(false);
    expect(isProfileSyncState({ ...STATE, errorMessage: 1 })).toBe(false);
    expect(isProfileSyncState({ ...STATE, lastSyncedAt: undefined })).toBe(false);
  });
});

describe("isProfileSyncEvent", () => {
  it("accepts events with or without a profile status", () => {
    expect(isProfileSyncEvent({ state: STATE, profileStatus: PROFILE_STATUS })).toBe(true);
    expect(isProfileSyncEvent({ state: STATE, profileStatus: null })).toBe(true);
  });

  it("rejects malformed events", () => {
    expect(isProfileSyncEvent("x")).toBe(false);
    expect(isProfileSyncEvent({ state: null, profileStatus: null })).toBe(false);
    expect(isProfileSyncEvent({ state: STATE })).toBe(false);
    expect(isProfileSyncEvent({ state: STATE, profileStatus: "x" })).toBe(false);
    expect(isProfileSyncEvent({ state: STATE, profileStatus: { ...PROFILE_STATUS, issues: null } })).toBe(false);
  });
});

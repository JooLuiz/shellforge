import type { ProfileSyncEvent, ProfileSyncPhase, ProfileSyncState } from "./types";

const PROFILE_SYNC_PHASES: readonly ProfileSyncPhase[] = [
  "checking",
  "synced",
  "outOfSync",
  "pending",
  "syncing",
  "failed",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

export function isProfileSyncState(value: unknown): value is ProfileSyncState {
  if (!isRecord(value)) {
    return false;
  }
  return (
    PROFILE_SYNC_PHASES.includes(value.phase as ProfileSyncPhase) &&
    isNullableString(value.errorMessage) &&
    isNullableString(value.lastSyncedAt)
  );
}

function isProfileStatusShape(value: unknown): boolean {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.profilePath === "string" &&
    typeof value.blockPresent === "boolean" &&
    typeof value.isHealthy === "boolean" &&
    Array.isArray(value.issues)
  );
}

/** Checks a profile sync event sent by the main process before the window uses it. */
export function isProfileSyncEvent(value: unknown): value is ProfileSyncEvent {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isProfileSyncState(value.state) &&
    (value.profileStatus === null || isProfileStatusShape(value.profileStatus))
  );
}

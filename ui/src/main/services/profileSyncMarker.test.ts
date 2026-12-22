import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSyncOwedMarker } from "./profileSyncMarker";

describe("createSyncOwedMarker", () => {
  let tempRoot = "";

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "shellforge-sync-marker-"));
  });

  afterEach(() => {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it("marks, reports and clears, creating missing folders", () => {
    const marker = createSyncOwedMarker(() => path.join(tempRoot, "nested", "profile-sync-pending"));

    expect(marker.isSet()).toBe(false);
    marker.mark();
    expect(marker.isSet()).toBe(true);
    marker.clear();
    expect(marker.isSet()).toBe(false);
    marker.clear();
    expect(marker.isSet()).toBe(false);
  });

  it("ignores failures", () => {
    const failing = createSyncOwedMarker(() => {
      throw new Error("no user data path");
    });

    expect(() => failing.mark()).not.toThrow();
    expect(() => failing.clear()).not.toThrow();
    expect(failing.isSet()).toBe(false);
  });
});

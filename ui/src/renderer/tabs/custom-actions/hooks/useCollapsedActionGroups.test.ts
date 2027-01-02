/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  COLLAPSED_GROUPS_STORAGE_KEY,
  readCollapsedGroups,
  useCollapsedActionGroups,
} from "./useCollapsedActionGroups";

const KNOWN_KEYS = ["Infra", ""];

function storedKeys(): unknown {
  return JSON.parse(localStorage.getItem(COLLAPSED_GROUPS_STORAGE_KEY) ?? "null");
}

describe("useCollapsedActionGroups", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("starts with every group expanded", () => {
    const { result } = renderHook(() => useCollapsedActionGroups(KNOWN_KEYS));

    expect(result.current.isCollapsed("Infra")).toBe(false);
    expect(result.current.isCollapsed("")).toBe(false);
  });

  it("toggles a group, persists it and keeps it after a remount", () => {
    const { result, unmount } = renderHook(() => useCollapsedActionGroups(KNOWN_KEYS));

    act(() => result.current.toggle("Infra"));
    expect(result.current.isCollapsed("Infra")).toBe(true);
    expect(storedKeys()).toEqual(["Infra"]);
    unmount();

    const remounted = renderHook(() => useCollapsedActionGroups(KNOWN_KEYS));
    expect(remounted.result.current.isCollapsed("Infra")).toBe(true);

    act(() => remounted.result.current.toggle("Infra"));
    expect(remounted.result.current.isCollapsed("Infra")).toBe(false);
    expect(storedKeys()).toEqual([]);
  });

  it("ignores and prunes stored names of groups that no longer exist", () => {
    localStorage.setItem(COLLAPSED_GROUPS_STORAGE_KEY, JSON.stringify(["Gone", "Infra"]));
    const { result } = renderHook(() => useCollapsedActionGroups(KNOWN_KEYS));

    expect(result.current.isCollapsed("Gone")).toBe(false);
    expect(result.current.isCollapsed("Infra")).toBe(true);
    expect(storedKeys()).toEqual(["Infra"]);
  });

  it("prunes a group that leaves the known keys", () => {
    localStorage.setItem(COLLAPSED_GROUPS_STORAGE_KEY, JSON.stringify(["Infra"]));
    const { result, rerender } = renderHook(
      ({ knownKeys }) => useCollapsedActionGroups(knownKeys),
      { initialProps: { knownKeys: KNOWN_KEYS } },
    );

    rerender({ knownKeys: [""] });
    expect(storedKeys()).toEqual([]);

    rerender({ knownKeys: KNOWN_KEYS });
    expect(result.current.isCollapsed("Infra")).toBe(false);
  });

  it("expands a collapsed group and ignores groups that are already expanded", () => {
    localStorage.setItem(COLLAPSED_GROUPS_STORAGE_KEY, JSON.stringify(["", "Infra"]));
    const { result } = renderHook(() => useCollapsedActionGroups(KNOWN_KEYS));

    act(() => result.current.expand(""));
    expect(result.current.isCollapsed("")).toBe(false);
    expect(storedKeys()).toEqual(["Infra"]);

    act(() => result.current.expand(""));
    expect(storedKeys()).toEqual(["Infra"]);
  });

  it("keeps working when storage writes throw", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    const { result } = renderHook(() => useCollapsedActionGroups(KNOWN_KEYS));

    act(() => result.current.toggle("Infra"));
    expect(result.current.isCollapsed("Infra")).toBe(true);
  });

  it("does nothing with storage when localStorage is missing", () => {
    vi.stubGlobal("localStorage", undefined);
    const { result } = renderHook(() => useCollapsedActionGroups(KNOWN_KEYS));

    act(() => result.current.toggle("Infra"));
    expect(result.current.isCollapsed("Infra")).toBe(true);
  });
});

describe("readCollapsedGroups", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ["corrupt JSON", "{", []],
    ["a non-array", "{}", []],
    ["non-string entries", JSON.stringify([1, "A", null]), ["A"]],
  ])("handles %s", (_label, storedValue, expected) => {
    localStorage.setItem(COLLAPSED_GROUPS_STORAGE_KEY, storedValue);

    expect(readCollapsedGroups()).toEqual(expected);
  });

  it("returns an empty list when nothing is stored", () => {
    expect(readCollapsedGroups()).toEqual([]);
  });

  it("returns an empty list when localStorage is missing", () => {
    vi.stubGlobal("localStorage", undefined);

    expect(readCollapsedGroups()).toEqual([]);
  });
});

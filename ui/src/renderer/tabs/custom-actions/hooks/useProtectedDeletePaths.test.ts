/**
 * @vitest-environment happy-dom
 */
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProtectedDeletePaths } from "../../../../shared/types";
import { useProtectedDeletePaths } from "./useProtectedDeletePaths";

const PROTECTED_PATHS: ProtectedDeletePaths = {
  homeFolders: ["C:/Users/me/Documents"],
  systemFolders: ["C:/Windows"],
};

function setApi(api: unknown): void {
  (window as unknown as { api?: unknown }).api = api;
}

afterEach(() => {
  setApi(undefined);
});

describe("useProtectedDeletePaths", () => {
  it("loads the protected folders from the preload bridge", async () => {
    const protectedDeleteTargets = vi.fn().mockResolvedValue(PROTECTED_PATHS);
    setApi({ paths: { protectedDeleteTargets } });

    const { result } = renderHook(() => useProtectedDeletePaths());

    expect(result.current).toBeNull();
    await waitFor(() => expect(result.current).toEqual(PROTECTED_PATHS));
    expect(protectedDeleteTargets).toHaveBeenCalledTimes(1);
  });

  it("stays null when the bridge is missing", () => {
    setApi(undefined);
    expect(renderHook(() => useProtectedDeletePaths()).result.current).toBeNull();

    setApi({ paths: {} });
    expect(renderHook(() => useProtectedDeletePaths()).result.current).toBeNull();
  });

  it("stays null when loading fails", async () => {
    const protectedDeleteTargets = vi.fn().mockRejectedValue(new Error("ipc down"));
    setApi({ paths: { protectedDeleteTargets } });

    const { result } = renderHook(() => useProtectedDeletePaths());

    await waitFor(() => expect(protectedDeleteTargets).toHaveBeenCalled());
    await Promise.resolve();
    expect(result.current).toBeNull();
  });

  it("ignores a result that arrives after unmount", async () => {
    let resolveLoad: (value: ProtectedDeletePaths) => void = () => undefined;
    const protectedDeleteTargets = vi.fn(
      () => new Promise<ProtectedDeletePaths>((resolve) => {
        resolveLoad = resolve;
      }),
    );
    setApi({ paths: { protectedDeleteTargets } });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const { result, unmount } = renderHook(() => useProtectedDeletePaths());
    unmount();
    resolveLoad(PROTECTED_PATHS);
    await Promise.resolve();

    expect(result.current).toBeNull();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});

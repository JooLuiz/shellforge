import { afterEach, describe, expect, it, vi } from "vitest";
import { getRendererPlatform, isWindowsRenderer } from "./appPlatform";

describe("appPlatform", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads the platform from window.api", () => {
    vi.stubGlobal("window", { api: { platform: "linux" } });
    expect(getRendererPlatform()).toBe("linux");
    expect(isWindowsRenderer()).toBe(false);

    vi.stubGlobal("window", { api: { platform: "win32" } });
    expect(isWindowsRenderer()).toBe(true);
  });

  it("falls back to win32 without a platform or a window", () => {
    vi.stubGlobal("window", { api: {} });
    expect(getRendererPlatform()).toBe("win32");

    vi.stubGlobal("window", undefined);
    expect(getRendererPlatform()).toBe("win32");
    expect(isWindowsRenderer()).toBe(true);
  });
});

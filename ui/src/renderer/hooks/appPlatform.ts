import { isWindowsPlatform } from "../../shared/platform";

interface PlatformGlobal {
  window?: { api?: { platform?: string } };
}

/** The app platform from the preload API; "win32" when it isn't there (tests, older mocks). */
export function getRendererPlatform(): string {
  return (globalThis as PlatformGlobal).window?.api?.platform ?? "win32";
}

/** True when the renderer runs on Windows, where the Windows-only features are shown. */
export function isWindowsRenderer(): boolean {
  return isWindowsPlatform(getRendererPlatform());
}

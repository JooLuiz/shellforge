/** `process.platform` checks shared by the main process and the renderer. */

const WINDOWS_PLATFORM = "win32";

/** True on Windows. An unknown platform (undefined) counts as Windows, the original target. */
export function isWindowsPlatform(platform: string | undefined): boolean {
  return (platform ?? WINDOWS_PLATFORM) === WINDOWS_PLATFORM;
}

/**
 * The shell a `shell` step uses when it sets none.
 * Keep in sync with commands/action-runner/handlers/shellInvocation.js defaultShellFor.
 */
export function getDefaultShell(platform: string | undefined): string {
  return isWindowsPlatform(platform) ? "powershell.exe" : "/bin/bash";
}

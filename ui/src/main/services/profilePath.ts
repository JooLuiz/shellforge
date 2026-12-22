import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

let cachedProfilePath: Promise<string> | null = null;

async function readProfilePathFromPowerShell(): Promise<string> {
  const { stdout } = await execFileAsync(
    "powershell",
    ["-NoProfile", "-Command", "$PROFILE.CurrentUserCurrentHost"],
    { encoding: "utf8", windowsHide: true },
  );
  const profilePath = stdout.trim();

  if (!profilePath) {
    throw new Error("Unable to resolve $PROFILE.CurrentUserCurrentHost");
  }

  return profilePath;
}

/** Resolves $PROFILE.CurrentUserCurrentHost once per session (the path rarely changes). */
export function resolveProfilePath(): Promise<string> {
  if (!cachedProfilePath) {
    const pending = readProfilePathFromPowerShell();
    cachedProfilePath = pending;
    pending.catch(() => {
      if (cachedProfilePath === pending) {
        cachedProfilePath = null;
      }
    });
  }
  return cachedProfilePath;
}

/** Forgets the cached path so the next call asks PowerShell again (used after a failed sync). */
export function clearProfilePathCache(): void {
  cachedProfilePath = null;
}

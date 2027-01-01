import path from "node:path";
import { isWindowsPlatform } from "../../shared/platform";
import { getRepoPaths, resolvePredefinedCommandBatPath } from "./repoPaths";

export interface ActionRunnerLauncher {
  command: string;
  cwd: string;
  spawnOptions: { shell: boolean; detached?: boolean };
}

/**
 * How Run Now starts the action runner. Windows: action-runner.bat through the shell, as before.
 * Elsewhere: action-runner.sh directly, detached, so the runner leads its own process group and
 * Stop can signal the whole tree (processGroupKill.ts).
 */
export function resolveActionRunnerLauncher(
  platform: NodeJS.Platform = process.platform,
): ActionRunnerLauncher {
  if (isWindowsPlatform(platform)) {
    const command = resolvePredefinedCommandBatPath("action-runner");
    return { command, cwd: path.win32.dirname(command), spawnOptions: { shell: true } };
  }

  const command = path.posix.join(
    getRepoPaths().runtimeRoot,
    "commands",
    "action-runner",
    "action-runner.sh",
  );
  return {
    command,
    cwd: path.posix.dirname(command),
    spawnOptions: { shell: false, detached: true },
  };
}

import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { killProcessGroup, type GroupKillDeps } from "./processGroupKill";

// taskkill exit codes: 0 = killed, 128 = no such process (it already ended).
const TASKKILL_DONE_EXIT_CODES = new Set([0, 128]);

function taskkillPath(env: NodeJS.ProcessEnv): string {
  // A full path, so a PATH without System32 can't break stopping.
  return path.win32.join(env.SystemRoot ?? env.SYSTEMROOT ?? "C:\\Windows", "System32", "taskkill.exe");
}

/**
 * Stops a process and everything it started; resolves true when the tree is gone.
 * The action runner is started through cmd.exe (shell: true), so on Windows killing the child
 * would only end cmd.exe and leave node and the step's commands running; taskkill /T ends the tree.
 * When taskkill fails, the child itself is still killed as a fallback, but the result is false.
 * Elsewhere the runner is started detached and leads its own process group, so the whole group
 * is signalled (processGroupKill.ts).
 */
export function killProcessTree(
  childProcess: ChildProcess,
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  groupKillDeps?: GroupKillDeps,
): Promise<boolean> {
  // Once the process exited, Windows may give its PID to an unrelated process, and taskkill /T
  // would end that one's tree. Nothing of ours is left to reach through that PID anyway.
  if (childProcess.exitCode != null || childProcess.signalCode != null) {
    return Promise.resolve(true);
  }

  if (typeof childProcess.pid !== "number") {
    return Promise.resolve(childProcess.kill());
  }

  if (platform !== "win32") {
    return killProcessGroup(childProcess, groupKillDeps);
  }

  return new Promise<boolean>((resolve) => {
    let isDone = false;
    const finish = (treeIsGone: boolean): void => {
      if (isDone) {
        return;
      }
      isDone = true;
      if (!treeIsGone) {
        childProcess.kill();
      }
      resolve(treeIsGone);
    };

    const killer = spawn(taskkillPath(env), ["/PID", String(childProcess.pid), "/T", "/F"], {
      windowsHide: true,
      stdio: "ignore",
    });
    killer.on("error", () => finish(false));
    killer.on("exit", (exitCode: number | null) => {
      finish(exitCode !== null && TASKKILL_DONE_EXIT_CODES.has(exitCode));
    });
  });
}

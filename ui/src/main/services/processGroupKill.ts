import type { ChildProcess } from "node:child_process";

export const GROUP_KILL_GRACE_MS = 2000;
const GROUP_KILL_POLL_MS = 100;

export interface GroupKillDeps {
  kill?: (pid: number, signal: NodeJS.Signals | 0) => void;
  graceMs?: number;
  pollMs?: number;
}

type KillOutcome = "ok" | "gone" | "error";

function defaultKill(pid: number, signal: NodeJS.Signals | 0): void {
  process.kill(pid, signal);
}

function isNoSuchProcess(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === "ESRCH";
}

/**
 * Stops a detached child's whole process group (pgid = its pid): SIGTERM first, then SIGKILL
 * after `graceMs` if the group is still there. Resolves true once the group is gone (ESRCH counts
 * as gone). Any other kill error falls back to killing the child itself and resolves false.
 */
export function killProcessGroup(child: ChildProcess, deps: GroupKillDeps = {}): Promise<boolean> {
  const kill = deps.kill ?? defaultKill;
  const graceMs = deps.graceMs ?? GROUP_KILL_GRACE_MS;
  const pollMs = deps.pollMs ?? GROUP_KILL_POLL_MS;
  const groupId = -(child.pid as number);

  const tryKill = (signal: NodeJS.Signals | 0): KillOutcome => {
    try {
      kill(groupId, signal);
      return "ok";
    } catch (error) {
      return isNoSuchProcess(error) ? "gone" : "error";
    }
  };

  return new Promise<boolean>((resolve) => {
    let isDone = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let graceTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = (groupIsGone: boolean): void => {
      if (isDone) {
        return;
      }
      isDone = true;
      if (pollTimer !== null) {
        clearInterval(pollTimer);
      }
      if (graceTimer !== null) {
        clearTimeout(graceTimer);
      }
      if (!groupIsGone) {
        child.kill();
      }
      resolve(groupIsGone);
    };

    const termOutcome = tryKill("SIGTERM");
    if (termOutcome !== "ok") {
      finish(termOutcome === "gone");
      return;
    }

    // A poll error (e.g. EPERM) is left to the SIGKILL below, which reports it.
    pollTimer = setInterval(() => {
      if (tryKill(0) === "gone") {
        finish(true);
      }
    }, pollMs);

    graceTimer = setTimeout(() => {
      finish(tryKill("SIGKILL") !== "error");
    }, graceMs);
  });
}

import type { ChildProcess } from "node:child_process";
import { killProcessTree } from "./processTreeKill";

interface ActiveRun {
  childProcess: ChildProcess;
  /** Called once the process tree was killed, so the run can end even if its pipes stay open. */
  onStopped: () => void;
  stopRequested: boolean;
}

const activeRuns = new Map<string, ActiveRun>();

export function isRunActive(runId: string): boolean {
  return activeRuns.has(runId);
}

export function registerRun(
  runId: string,
  childProcess: ChildProcess,
  onStopped: () => void = () => undefined,
): void {
  activeRuns.set(runId, { childProcess, onStopped, stopRequested: false });
}

export function unregisterRun(runId: string): void {
  activeRuns.delete(runId);
}

export function wasStopRequested(runId: string): boolean {
  return activeRuns.get(runId)?.stopRequested === true;
}

/**
 * Resolves false when no run with this id is active (already finished or unknown)
 * or when its process tree could not be killed, so the user can try again.
 */
export async function stopRun(runId: string): Promise<boolean> {
  const run = activeRuns.get(runId);
  if (!run) {
    return false;
  }
  run.stopRequested = true;
  const isStopped = await killProcessTree(run.childProcess);
  if (isStopped) {
    run.onStopped();
  }
  return isStopped;
}

export function stopAllRuns(): void {
  for (const runId of Array.from(activeRuns.keys())) {
    void stopRun(runId);
  }
}

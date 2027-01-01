import { spawn } from "node:child_process";
import type {
  RunCustomActionInput,
  RunCustomActionResult,
  RunCustomActionStatus,
  RunOutputChunk,
} from "../../shared/types";
import { readConfig } from "./configService";
import { isRunActive, registerRun, unregisterRun, wasStopRequested } from "./customActionRuns";
import { resolveActionRunnerLauncher } from "./actionRunnerLauncher";
import { getRepoPaths } from "./repoPaths";
import { createRunOutputBatcher } from "./runOutputBatcher";

/** How long a stopped run waits for its output pipes to close after its process exited. */
export const STOP_SETTLE_GRACE_MS = 2000;

export interface RunCustomActionOptions {
  /** Receives the runner's output in batches while it runs. */
  onOutput?: (chunks: RunOutputChunk[]) => void;
  /** Tests only: the platform to launch for (default process.platform). */
  platform?: NodeJS.Platform;
}

function buildCliArgs(input: RunCustomActionInput): string[] {
  const actionArgs = Object.entries(input.args)
    .filter((entry) => entry[1].trim().length > 0)
    .map(([argName, argValue]) => `--arg.${argName}=${argValue}`);

  const verboseArgs = input.verbose === true ? ["--verbose"] : [];
  return [`--action=${input.actionName}`, ...verboseArgs, ...actionArgs];
}

function toStatus(exitCode: number | null, stopRequested: boolean): RunCustomActionStatus {
  if (exitCode === 0) {
    return "success";
  }
  return stopRequested ? "stopped" : "failed";
}

function validateRunId(runId: unknown): string {
  if (typeof runId !== "string" || runId.trim().length === 0) {
    throw new Error("Run id cannot be empty.");
  }
  if (isRunActive(runId)) {
    throw new Error(`Run "${runId}" is already running.`);
  }
  return runId;
}

export async function runCustomAction(
  input: RunCustomActionInput,
  options: RunCustomActionOptions = {},
): Promise<RunCustomActionResult> {
  const runId = validateRunId(input.runId);
  const actionName = input.actionName.trim();
  if (!actionName) {
    throw new Error("Action name cannot be empty.");
  }

  const appConfig = readConfig();
  if (!appConfig.actionRunner[actionName]) {
    throw new Error(`Action "${actionName}" does not exist in config.`);
  }

  const { userDataRoot } = getRepoPaths();
  const launcher = resolveActionRunnerLauncher(options.platform);
  const args = buildCliArgs({ ...input, actionName });
  const onOutput = options.onOutput ?? (() => undefined);

  return new Promise<RunCustomActionResult>((resolve, reject) => {
    const childProcess = spawn(launcher.command, args, {
      cwd: launcher.cwd,
      ...launcher.spawnOptions,
      windowsHide: true,
      env: {
        ...process.env,
        SHELLFORGE_USER_DATA: userDataRoot,
      },
    });
    const batcher = createRunOutputBatcher(onOutput);
    let isSettled = false;
    let hasExited = false;
    let lastExitCode: number | null = null;
    let isForceSettleRequested = false;
    let forceSettleTimer: ReturnType<typeof setTimeout> | null = null;

    const settle = (finish: () => void): void => {
      if (isSettled) {
        return;
      }
      isSettled = true;
      if (forceSettleTimer !== null) {
        clearTimeout(forceSettleTimer);
        forceSettleTimer = null;
      }
      // Output first: Electron delivers it to the window before the result.
      batcher.flush();
      unregisterRun(runId);
      finish();
    };

    // After a successful stop, a leftover background process can still hold the output pipes,
    // so "close" may never come: end the run a little after the process itself exited.
    const startForceSettleTimer = (): void => {
      if (isSettled || forceSettleTimer !== null) {
        return;
      }
      forceSettleTimer = setTimeout(() => {
        childProcess.stdout?.destroy();
        childProcess.stderr?.destroy();
        settle(() => resolve({ status: toStatus(lastExitCode, true), exitCode: lastExitCode }));
      }, STOP_SETTLE_GRACE_MS);
    };

    registerRun(runId, childProcess, () => {
      isForceSettleRequested = true;
      if (hasExited) {
        startForceSettleTimer();
      }
    });

    // Decoding per stream keeps a multi-byte character split across chunks whole.
    childProcess.stdout?.setEncoding("utf8");
    childProcess.stderr?.setEncoding("utf8");
    childProcess.stdout?.on("data", (chunk: string) => batcher.push("stdout", String(chunk)));
    childProcess.stderr?.on("data", (chunk: string) => batcher.push("stderr", String(chunk)));

    childProcess.on("error", (error) => {
      settle(() => reject(error));
    });

    childProcess.on("exit", (exitCode: number | null) => {
      hasExited = true;
      lastExitCode = exitCode;
      if (isForceSettleRequested) {
        startForceSettleTimer();
      }
    });

    childProcess.on("close", (exitCode: number | null) => {
      const status = toStatus(exitCode, wasStopRequested(runId));
      settle(() => resolve({ status, exitCode }));
    });
  });
}

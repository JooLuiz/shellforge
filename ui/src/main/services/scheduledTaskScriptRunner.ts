import { execFileSync } from "node:child_process";
import fs from "node:fs";
import {
  SCHEDULED_TASK_STILL_REGISTERED_ERROR,
} from "../../shared/scheduledTaskMessages";
import { extractExecOutput, outputReportsAccessDenied, toErrorMessage } from "./powerShellRunner";
import { getRepoPaths } from "./repoPaths";
import { findRootTask, readTaskRegistry } from "./scheduledTaskRegistry";
import { resolveScheduledTaskScriptPath } from "./scheduledTaskPathUtils";
import {
  outputReportsRegistrationFailure,
  outputReportsRegistrationSuccess,
  outputRequiresAdministrator,
  SCHEDULED_TASK_ADMIN_REQUIRED_ERROR,
  SCHEDULED_TASK_REGISTRATION_FAILED_ERROR,
} from "./scheduledTaskScriptErrors";

export interface ScheduledTaskScriptOutput {
  stdout: string;
  stderr: string;
}

function assertScheduledTaskScriptSucceeded(
  stdout: string,
  stderr: string,
  fileName: string,
  isEnabled: boolean,
): void {
  if (outputRequiresAdministrator(stdout, stderr)) {
    throw new Error(SCHEDULED_TASK_ADMIN_REQUIRED_ERROR);
  }

  if (outputReportsRegistrationFailure(stdout, stderr)) {
    throw new Error(
      `Failed to ${isEnabled ? "enable" : "disable"} scheduled task from "${fileName}". The Windows scheduled task could not be created.`,
    );
  }

  if (isEnabled && !outputReportsRegistrationSuccess(stdout, stderr)) {
    throw new Error(SCHEDULED_TASK_REGISTRATION_FAILED_ERROR);
  }
}

export function buildScheduledTaskCommandArgs(scriptPath: string, isEnabled: boolean): string[] {
  const commandArgs = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptPath];
  if (!isEnabled) {
    commandArgs.push("-Remove");
  }
  return commandArgs;
}

/** Runs a setup script (with `-Remove` when turning the task off) and returns its output. */
export function runScheduledTaskScript(
  fileName: string,
  isEnabled: boolean,
): ScheduledTaskScriptOutput {
  const { scheduledTasksDir } = getRepoPaths();
  const scriptPath = resolveScheduledTaskScriptPath(scheduledTasksDir, fileName);
  if (!fs.existsSync(scriptPath)) {
    throw new Error(`Scheduled task script not found: ${scriptPath}`);
  }

  const commandArgs = buildScheduledTaskCommandArgs(scriptPath, isEnabled);

  let stdout = "";
  let stderr = "";

  try {
    stdout = execFileSync("powershell", commandArgs, {
      encoding: "utf8",
      stdio: "pipe",
    });
  } catch (error) {
    const extractedOutput = extractExecOutput(error);
    stdout = extractedOutput.stdout;
    stderr = extractedOutput.stderr;
    assertScheduledTaskScriptSucceeded(stdout, stderr, fileName, isEnabled);
    throw new Error(
      `Failed to ${isEnabled ? "enable" : "disable"} scheduled task from "${fileName}". ${toErrorMessage(
        error,
      )}`,
    );
  }

  assertScheduledTaskScriptSucceeded(stdout, stderr, fileName, isEnabled);
  return { stdout, stderr };
}

/**
 * Checks Task Scheduler after a `-Remove` run. The script reports success even when
 * Unregister-ScheduledTask fails (its error isn't terminating), so the result must be verified.
 * When Task Scheduler can't be read, only an access-denied error in the output counts as a failure:
 * the removal is then unconfirmed, and the next list shows the status as unknown.
 */
export async function assertTaskRemoved(
  taskName: string,
  output: ScheduledTaskScriptOutput,
  adminRequiredError: string,
): Promise<void> {
  const accessDenied = outputReportsAccessDenied(output.stdout, output.stderr);
  const snapshot = await readTaskRegistry();
  if (!snapshot.ok) {
    if (accessDenied) {
      throw new Error(adminRequiredError);
    }
    return;
  }

  if (!findRootTask(snapshot.tasks, taskName)) {
    return;
  }

  throw new Error(accessDenied ? adminRequiredError : SCHEDULED_TASK_STILL_REGISTERED_ERROR);
}

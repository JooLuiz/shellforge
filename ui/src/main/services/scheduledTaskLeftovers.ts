import type { LeftoverScheduledTask } from "../../shared/types";
import {
  SCHEDULED_TASK_LEFTOVER_HAS_SCRIPT_ERROR,
  SCHEDULED_TASK_LEFTOVER_NOT_FOUND_ERROR,
  SCHEDULED_TASK_STILL_REGISTERED_ERROR,
  SCHEDULED_TASK_UNREGISTER_ADMIN_REQUIRED_ERROR,
} from "../../shared/scheduledTaskMessages";
import {
  describePowerShellFailure,
  extractExecOutput,
  outputReportsAccessDenied,
  runPowerShellScriptAsync,
} from "./powerShellRunner";
import {
  findRootTask,
  isSameTaskName,
  readTaskRegistry,
  readTaskRegistryOrThrow,
  ROOT_TASK_PATH,
  type RegisteredTask,
} from "./scheduledTaskRegistry";

/**
 * Arguments every ShellForge setup script (current and older versions) gives powershell.exe:
 * `-NoProfile -ExecutionPolicy Bypass -Command ". '<profile path>'; <command>"`.
 */
const SHELLFORGE_TASK_ARGUMENTS_PATTERN =
  /^-NoProfile -ExecutionPolicy Bypass -Command "\. '[^']*'; (.+)"$/s;

const TASK_NAME_ENV_VAR = "SHELLFORGE_TASK_NAME";
const TASK_NOT_FOUND_MARKER = "SHELLFORGE_TASK_NOT_FOUND";

/**
 * Unregisters the root task whose name equals the env var exactly. `-TaskName` would treat
 * `[`, `]`, `*` and `?` as wildcards and could match a different task.
 */
const UNREGISTER_TASK_SCRIPT = [
  `$found = @(Get-ScheduledTask -TaskPath '${ROOT_TASK_PATH}' -ErrorAction SilentlyContinue | Where-Object { $_.TaskName -eq $env:${TASK_NAME_ENV_VAR} })`,
  `if ($found.Count -eq 0) { Write-Output '${TASK_NOT_FOUND_MARKER}'; return }`,
  "$found | Unregister-ScheduledTask -Confirm:$false",
];

/** Returns the command a ShellForge-created task runs, or null when the task wasn't made by a setup script. */
export function readShellForgeTaskCommand(task: RegisteredTask): string | null {
  if (task.path !== ROOT_TASK_PATH) {
    return null;
  }

  const executable = task.execute.trim().replace(/^"|"$/g, "");
  if (!/(^|\\)powershell(\.exe)?$/i.test(executable)) {
    return null;
  }

  const match = SHELLFORGE_TASK_ARGUMENTS_PATTERN.exec(task.arguments.trim());
  return match ? match[1].trim() : null;
}

function isOwnedByScript(taskName: string, scriptTaskNames: string[]): boolean {
  return scriptTaskNames.some((scriptTaskName) => isSameTaskName(scriptTaskName, taskName));
}

/** ShellForge-created tasks in the root folder whose name no script in scheduled-tasks/ uses. */
export function findLeftoverTasks(
  tasks: RegisteredTask[],
  scriptTaskNames: string[],
): LeftoverScheduledTask[] {
  return tasks
    .filter((task) => !isOwnedByScript(task.name, scriptTaskNames))
    .flatMap((task) => {
      const command = readShellForgeTaskCommand(task);
      return command === null ? [] : [{ taskName: task.name, state: task.state, command }];
    })
    .sort((left, right) => left.taskName.localeCompare(right.taskName));
}

/**
 * Unregisters a leftover task. The task is checked again first, so only a ShellForge-created task
 * in the root folder that still has no script can be removed (the renderer can't remove other tasks).
 */
export async function removeLeftoverTask(
  taskName: string,
  scriptTaskNames: string[],
): Promise<void> {
  if (typeof taskName !== "string" || taskName.length === 0) {
    throw new Error(SCHEDULED_TASK_LEFTOVER_NOT_FOUND_ERROR);
  }

  const task = findRootTask(await readTaskRegistryOrThrow(), taskName);
  if (!task || readShellForgeTaskCommand(task) === null) {
    throw new Error(SCHEDULED_TASK_LEFTOVER_NOT_FOUND_ERROR);
  }
  if (isOwnedByScript(task.name, scriptTaskNames)) {
    throw new Error(SCHEDULED_TASK_LEFTOVER_HAS_SCRIPT_ERROR);
  }

  let stdout: string;
  try {
    // The exact stored name is passed through the environment: no quoting or encoding issues.
    ({ stdout } = await runPowerShellScriptAsync(UNREGISTER_TASK_SCRIPT, {
      env: { [TASK_NAME_ENV_VAR]: task.name },
    }));
  } catch (error) {
    const output = extractExecOutput(error);
    if (outputReportsAccessDenied(output.stdout, output.stderr)) {
      throw new Error(SCHEDULED_TASK_UNREGISTER_ADMIN_REQUIRED_ERROR);
    }
    throw new Error(`Failed to remove scheduled task "${task.name}". ${describePowerShellFailure(error)}`);
  }

  if (stdout.includes(TASK_NOT_FOUND_MARKER)) {
    throw new Error(SCHEDULED_TASK_LEFTOVER_NOT_FOUND_ERROR);
  }

  // Unregister-ScheduledTask ran with errors stopping the script, so a failed check isn't a failure.
  const snapshot = await readTaskRegistry();
  if (snapshot.ok && findRootTask(snapshot.tasks, task.name)) {
    throw new Error(SCHEDULED_TASK_STILL_REGISTERED_ERROR);
  }
}

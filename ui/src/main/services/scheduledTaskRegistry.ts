import { SCHEDULED_TASK_REGISTRY_UNAVAILABLE_ERROR } from "../../shared/scheduledTaskMessages";
import type { ScheduledTaskRegistrationStatus } from "../../shared/types";
import { describePowerShellFailure, runPowerShellScriptAsync } from "./powerShellRunner";

/** One task as listed by Get-ScheduledTask (first action that runs a program). */
export interface RegisteredTask {
  name: string;
  path: string;
  state: string;
  execute: string;
  arguments: string;
}

export type TaskRegistrySnapshot =
  | { ok: true; tasks: RegisteredTask[] }
  | { ok: false; error: string };

/** Setup scripts register their tasks in the Task Scheduler root folder. */
export const ROOT_TASK_PATH = "\\";

const BYTE_ORDER_MARK = 0xfeff;
const REGISTRY_TIMEOUT_MS = 30000;
const REGISTRY_MAX_BUFFER = 16 * 1024 * 1024;

// Per-task errors are skipped (one unreadable task must not hide every status); a lookup that
// returns nothing but errors is still a failure.
const LIST_TASKS_SCRIPT = [
  "$allTasks = @(Get-ScheduledTask -ErrorAction SilentlyContinue -ErrorVariable listErrors)",
  "if ($allTasks.Count -eq 0 -and $listErrors.Count -gt 0) { throw $listErrors[0] }",
  "$items = @($allTasks | ForEach-Object {",
  "  $execute = ''",
  "  $arguments = ''",
  "  try {",
  "    $execAction = @($_.Actions | Where-Object { $_.PSObject.Properties['Execute'] -and $_.Execute }) | Select-Object -First 1",
  "    if ($execAction) { $execute = [string]$execAction.Execute; $arguments = [string]$execAction.Arguments }",
  "  } catch { }",
  "  [pscustomobject]@{",
  "    name = [string]$_.TaskName",
  "    path = [string]$_.TaskPath",
  "    state = [string]$_.State",
  "    execute = $execute",
  "    arguments = $arguments",
  "  }",
  "})",
  "ConvertTo-Json -InputObject $items -Compress -Depth 2",
];

function toText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Parses the JSON printed by LIST_TASKS_SCRIPT; throws on anything that isn't a list of tasks. */
export function parseTaskRegistryOutput(output: string): RegisteredTask[] {
  const withoutBom = output.charCodeAt(0) === BYTE_ORDER_MARK ? output.slice(1) : output;
  const trimmedOutput = withoutBom.trim();
  if (trimmedOutput.length === 0) {
    throw new Error("Task Scheduler returned no output.");
  }

  const parsed: unknown = JSON.parse(trimmedOutput);
  if (!Array.isArray(parsed)) {
    throw new Error("Task Scheduler output is not a list.");
  }

  return parsed
    .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === "object")
    .map((entry) => ({
      name: toText(entry.name),
      path: toText(entry.path),
      state: toText(entry.state),
      execute: toText(entry.execute),
      arguments: toText(entry.arguments),
    }))
    .filter((task) => task.name.length > 0);
}

/** Reads every task from Windows Task Scheduler. Never throws: a failure is returned as `ok: false`. */
export async function readTaskRegistry(): Promise<TaskRegistrySnapshot> {
  try {
    const { stdout } = await runPowerShellScriptAsync(LIST_TASKS_SCRIPT, {
      timeoutMs: REGISTRY_TIMEOUT_MS,
      maxBuffer: REGISTRY_MAX_BUFFER,
    });
    return { ok: true, tasks: parseTaskRegistryOutput(stdout) };
  } catch (error) {
    return { ok: false, error: describePowerShellFailure(error) };
  }
}

/** Like readTaskRegistry, but throws when Task Scheduler can't be read. */
export async function readTaskRegistryOrThrow(): Promise<RegisteredTask[]> {
  const snapshot = await readTaskRegistry();
  if (!snapshot.ok) {
    throw new Error(`${SCHEDULED_TASK_REGISTRY_UNAVAILABLE_ERROR} ${snapshot.error}`);
  }
  return snapshot.tasks;
}

/** Task names are case-insensitive in Task Scheduler. */
export function isSameTaskName(left: string, right: string): boolean {
  return left.toUpperCase() === right.toUpperCase();
}

export function findRootTask(tasks: RegisteredTask[], taskName: string): RegisteredTask | undefined {
  return tasks.find((task) => task.path === ROOT_TASK_PATH && isSameTaskName(task.name, taskName));
}

export function toRegistrationStatus(
  snapshot: TaskRegistrySnapshot,
  taskName: string,
): ScheduledTaskRegistrationStatus {
  if (!snapshot.ok) {
    return "unknown";
  }

  const task = findRootTask(snapshot.tasks, taskName);
  if (!task) {
    return "notRegistered";
  }

  return task.state === "Disabled" ? "disabled" : "registered";
}

export { isRegisteredStatus } from "../../shared/scheduledTaskRegistration";

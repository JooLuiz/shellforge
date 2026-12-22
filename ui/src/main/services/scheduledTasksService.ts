import fs from "node:fs";
import path from "node:path";
import { validateScheduledTaskActionName } from "../../shared/scheduledTaskActionName";
import {
  SCHEDULED_TASK_REGISTRY_UNAVAILABLE_ERROR,
  SCHEDULED_TASK_UNREGISTER_ADMIN_REQUIRED_ERROR,
} from "../../shared/scheduledTaskMessages";
import type {
  DeleteScheduledTaskOptions,
  ScheduledTaskInput,
  ScheduledTaskRecord,
  ScheduledTasksOverview,
} from "../../shared/types";
import { toErrorMessage } from "./powerShellRunner";
import { listScheduledTaskRecords, parseScheduledTaskContent, readTaskNameFromContent } from "./ps1Parser";
import { buildScheduledTaskFileName, generateScheduledTaskScript } from "./ps1Template";
import { getRepoPaths } from "./repoPaths";
import { validateScheduledTaskInput } from "./scheduledTaskInputValidation";
import { findLeftoverTasks, removeLeftoverTask } from "./scheduledTaskLeftovers";
import { resolveScheduledTaskScriptPath } from "./scheduledTaskPathUtils";
import {
  findRootTask,
  isRegisteredStatus,
  readTaskRegistry,
  readTaskRegistryOrThrow,
  toRegistrationStatus,
  type RegisteredTask,
} from "./scheduledTaskRegistry";
import { SCHEDULED_TASK_ADMIN_REQUIRED_ERROR, SCHEDULED_TASK_REGISTRATION_FAILED_ERROR } from "./scheduledTaskScriptErrors";
import { assertTaskRemoved, runScheduledTaskScript } from "./scheduledTaskScriptRunner";

export { buildScheduledTaskCommandArgs } from "./scheduledTaskScriptRunner";

/** The Windows task name a script registers (also read from scripts that failed to parse). */
function readScriptTaskName(taskRecord: ScheduledTaskRecord): string | undefined {
  return taskRecord.parseError === undefined ? taskRecord.actionName : taskRecord.taskName;
}

export async function listScheduledTasks(): Promise<ScheduledTasksOverview> {
  const snapshot = await readTaskRegistry();
  const taskRecords = listScheduledTaskRecords();

  const tasks = taskRecords.map((taskRecord): ScheduledTaskRecord => {
    const actionNameError =
      taskRecord.parseError === undefined
        ? validateScheduledTaskActionName(taskRecord.actionName) ?? undefined
        : undefined;
    const taskName = readScriptTaskName(taskRecord);
    const registrationStatus =
      taskName === undefined ? "unknown" : toRegistrationStatus(snapshot, taskName);

    return {
      ...taskRecord,
      actionNameError,
      registrationStatus,
      isEnabled: isRegisteredStatus(registrationStatus),
    };
  });

  if (!snapshot.ok) {
    return {
      tasks,
      leftoverTasks: [],
      registryError: `${SCHEDULED_TASK_REGISTRY_UNAVAILABLE_ERROR} ${snapshot.error}`,
    };
  }

  const scriptTaskNames = taskRecords
    .map(readScriptTaskName)
    .filter((taskName): taskName is string => taskName !== undefined);
  return { tasks, leftoverTasks: findLeftoverTasks(snapshot.tasks, scriptTaskNames) };
}

function readScriptContent(fileName: string): string {
  const { scheduledTasksDir } = getRepoPaths();
  const scriptPath = resolveScheduledTaskScriptPath(scheduledTasksDir, fileName);
  return fs.readFileSync(scriptPath, "utf8");
}

function readActionNameFromScript(fileName: string): string {
  return parseScheduledTaskContent(fileName, readScriptContent(fileName)).actionName;
}

function readPreviousActionName(
  scheduledTasksDir: string,
  originalFileName: string,
): string | null {
  const oldFilePath = resolveScheduledTaskScriptPath(scheduledTasksDir, originalFileName);
  if (!fs.existsSync(oldFilePath)) {
    return null;
  }

  const oldScriptContent = fs.readFileSync(oldFilePath, "utf8");
  return parseScheduledTaskContent(originalFileName, oldScriptContent).actionName;
}

/** Reads Task Scheduler before anything is written, so a failed lookup leaves no file behind. */
async function readRegistryBeforeSave(): Promise<RegisteredTask[]> {
  try {
    return await readTaskRegistryOrThrow();
  } catch (error) {
    throw new Error(`${toErrorMessage(error)} Nothing was saved.`);
  }
}

interface PreviousScript {
  fileName: string;
  actionName: string | null;
}

/**
 * The old task was already removed when the renamed one failed to register: register the old
 * script again (its file is still there), so the task keeps running. Always throws.
 */
function restorePreviousTask(
  previousFileName: string,
  previousActionName: string,
  registerError: unknown,
): never {
  const registerMessage = toErrorMessage(registerError);
  try {
    runScheduledTaskScript(previousFileName, true);
  } catch (restoreError) {
    throw new Error(
      `${registerMessage} Registering "${previousActionName}" again also failed, so it is no longer in Task Scheduler: ${toErrorMessage(restoreError)}`,
    );
  }
  throw new Error(`${registerMessage} The old task was registered again.`);
}

function isSameScriptFile(originalFileName: string | undefined, nextFileName: string): boolean {
  // Windows file names ignore case.
  return originalFileName?.toLowerCase() === nextFileName.toLowerCase();
}

async function syncScheduledTaskAfterSave(
  input: ScheduledTaskInput,
  nextFileName: string,
  previousScript: PreviousScript | null,
  registeredTasks: RegisteredTask[],
): Promise<void> {
  if (previousScript) {
    const previousActionName = previousScript.actionName;
    if (previousActionName && findRootTask(registeredTasks, previousActionName)) {
      const output = runScheduledTaskScript(previousScript.fileName, false);
      // Without this check the old task could keep running next to the renamed one.
      await assertTaskRemoved(previousActionName, output, SCHEDULED_TASK_ADMIN_REQUIRED_ERROR);
      try {
        runScheduledTaskScript(nextFileName, true);
      } catch (registerError) {
        restorePreviousTask(previousScript.fileName, previousActionName, registerError);
      }
    }
    return;
  }

  if (findRootTask(registeredTasks, input.actionName)) {
    runScheduledTaskScript(nextFileName, true);
  }
}

export async function saveScheduledTask(input: ScheduledTaskInput): Promise<string> {
  validateScheduledTaskInput(input);

  const { scheduledTasksDir } = getRepoPaths();
  const nextFileName = buildScheduledTaskFileName(input.actionName);
  const nextFilePath = path.join(scheduledTasksDir, nextFileName);
  const isSameFile = isSameScriptFile(input.originalFileName, nextFileName);
  if (!isSameFile && fs.existsSync(nextFilePath)) {
    throw new Error(
      `A scheduled task script named "${nextFileName}" already exists. Choose another action name.`,
    );
  }
  const previousScript: PreviousScript | null =
    input.originalFileName && !isSameFile
      ? {
          fileName: input.originalFileName,
          actionName: readPreviousActionName(scheduledTasksDir, input.originalFileName),
        }
      : null;

  const registeredTasks = await readRegistryBeforeSave();

  fs.writeFileSync(nextFilePath, generateScheduledTaskScript(input), "utf8");

  try {
    await syncScheduledTaskAfterSave(input, nextFileName, previousScript, registeredTasks);
  } catch (error) {
    if (!previousScript) {
      throw new Error(
        `Saved script but failed to update Windows scheduled task. ${toErrorMessage(error)}`,
      );
    }
    // Keep only the old script, so the list matches what Windows still has. The new file
    // didn't exist before this save (saving onto another script is refused above).
    fs.unlinkSync(nextFilePath);
    throw new Error(`Could not rename the scheduled task. ${toErrorMessage(error)}`);
  }

  if (previousScript) {
    const oldFilePath = resolveScheduledTaskScriptPath(scheduledTasksDir, previousScript.fileName);
    if (fs.existsSync(oldFilePath)) {
      fs.unlinkSync(oldFilePath);
    }
  }

  return nextFileName;
}

/**
 * Deletes a script. With `unregister`, the Windows task is removed first (and checked); if that
 * fails, the script is kept so the task can still be managed from the app.
 */
export async function deleteScheduledTask(
  fileName: string,
  options?: DeleteScheduledTaskOptions,
): Promise<void> {
  const { scheduledTasksDir } = getRepoPaths();
  const filePath = resolveScheduledTaskScriptPath(scheduledTasksDir, fileName);
  if (!fs.existsSync(filePath)) {
    return;
  }

  if (options?.unregister === true) {
    const taskName = readTaskNameFromContent(readScriptContent(fileName));
    if (taskName === undefined) {
      throw new Error(
        `Cannot remove the Windows scheduled task: "${fileName}" has no "$TaskName" assignment.`,
      );
    }
    const output = runScheduledTaskScript(fileName, false);
    await assertTaskRemoved(taskName, output, SCHEDULED_TASK_UNREGISTER_ADMIN_REQUIRED_ERROR);
  }

  fs.unlinkSync(filePath);
}

export async function toggleScheduledTask(fileName: string, isEnabled: boolean): Promise<void> {
  const actionName = readActionNameFromScript(fileName);
  const actionNameValidationError = validateScheduledTaskActionName(actionName);
  if (actionNameValidationError) {
    throw new Error(actionNameValidationError);
  }

  const output = runScheduledTaskScript(fileName, isEnabled);

  if (!isEnabled) {
    await assertTaskRemoved(actionName, output, SCHEDULED_TASK_ADMIN_REQUIRED_ERROR);
    return;
  }

  // The script already reported success; only a lookup that works and misses the task is a failure.
  const snapshot = await readTaskRegistry();
  if (snapshot.ok && !findRootTask(snapshot.tasks, actionName)) {
    throw new Error(SCHEDULED_TASK_REGISTRATION_FAILED_ERROR);
  }
}

/** Removes a ShellForge-created Windows task that no script refers to. */
export async function removeLeftoverScheduledTask(taskName: string): Promise<void> {
  const scriptTaskNames = listScheduledTaskRecords()
    .map(readScriptTaskName)
    .filter((name): name is string => name !== undefined);
  await removeLeftoverTask(taskName, scriptTaskNames);
}

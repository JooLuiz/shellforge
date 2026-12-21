import type { ChildProcess, execFile } from "node:child_process";
import type { Mock } from "vitest";
import type { RegisteredTask } from "../main/services/scheduledTaskRegistry";
import type { ScheduledTaskRecord } from "../shared/types";

export const PROFILE_PATH = "C:\\Users\\me\\Documents\\WindowsPowerShell\\Microsoft.PowerShell_profile.ps1";

export function buildTaskRecord(overrides: Partial<ScheduledTaskRecord> = {}): ScheduledTaskRecord {
  return {
    fileName: "setup-bater-ponto-task.ps1",
    actionName: "BaterPonto",
    triggerTimes: ["08:00"],
    weekdays: ["Monday"],
    command: "bater-ponto",
    isEnabled: false,
    registrationStatus: "unknown",
    ...overrides,
  };
}

/** A task as a ShellForge setup script registers it (root folder, powershell.exe, profile + command). */
export function shellForgeTask(
  name: string,
  command = "bater-ponto",
  overrides: Partial<RegisteredTask> = {},
): RegisteredTask {
  return {
    name,
    path: "\\",
    state: "Ready",
    execute: "powershell.exe",
    arguments: `-NoProfile -ExecutionPolicy Bypass -Command ". '${PROFILE_PATH}'; ${command}"`,
    ...overrides,
  };
}

export function otherTask(name: string, overrides: Partial<RegisteredTask> = {}): RegisteredTask {
  return {
    name,
    path: "\\Microsoft\\Windows\\",
    state: "Ready",
    execute: "C:\\Windows\\system32\\sc.exe",
    arguments: "start wuauserv",
    ...overrides,
  };
}

export type ExecFileResponse =
  | { stdout: string; stderr?: string }
  | { error: Error; stdout?: string; stderr?: string };

/** Registry output as printed by the lookup script. */
export function registryResponse(tasks: RegisteredTask[]): ExecFileResponse {
  return { stdout: JSON.stringify(tasks) };
}

export function failedResponse(message: string, stderr = ""): ExecFileResponse {
  return { error: new Error(message), stdout: "", stderr };
}

/**
 * Makes the mocked execFile answer calls in order; the last response repeats.
 * Each call's arguments stay available on the mock for assertions.
 */
export function mockExecFileResponses(
  execFileMock: Mock<typeof execFile>,
  ...responses: ExecFileResponse[]
): void {
  let callIndex = 0;
  execFileMock.mockImplementation(((...callArgs: unknown[]) => {
    const response = responses[Math.min(callIndex, responses.length - 1)];
    callIndex += 1;
    const callback = callArgs.find((arg) => typeof arg === "function") as
      | ((error: Error | null, stdout: string, stderr: string) => void)
      | undefined;
    if ("error" in response) {
      callback?.(response.error, response.stdout ?? "", response.stderr ?? "");
    } else {
      callback?.(null, response.stdout, response.stderr ?? "");
    }
    return {} as ChildProcess;
  }) as unknown as typeof execFile);
}

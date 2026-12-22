import { execFile } from "node:child_process";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  failedResponse,
  mockExecFileResponses,
  registryResponse,
  shellForgeTask,
} from "../../test/scheduledTaskFixtures";
import {
  findRootTask,
  isRegisteredStatus,
  parseTaskRegistryOutput,
  readTaskRegistry,
  readTaskRegistryOrThrow,
  toRegistrationStatus,
} from "./scheduledTaskRegistry";

vi.mock("node:child_process", () => ({
  execFile: vi.fn(),
}));

describe("scheduledTaskRegistry", () => {
  const execFileMock = vi.mocked(execFile);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("parseTaskRegistryOutput", () => {
    it("parses the task list and drops entries without a name", () => {
      const output = `${String.fromCharCode(0xfeff)}${JSON.stringify([
        { name: "A", path: "\\", state: "Ready", execute: "x.exe", arguments: "-a" },
        { name: "", path: "\\" },
        null,
        "text",
        { name: "B", path: 3 },
      ])}\r\n`;

      expect(parseTaskRegistryOutput(output)).toEqual([
        { name: "A", path: "\\", state: "Ready", execute: "x.exe", arguments: "-a" },
        { name: "B", path: "", state: "", execute: "", arguments: "" },
      ]);
    });

    it("accepts an empty list", () => {
      expect(parseTaskRegistryOutput("[]")).toEqual([]);
    });

    it.each([
      ["", "Task Scheduler returned no output."],
      ['{"name":"A"}', "Task Scheduler output is not a list."],
    ])("rejects %j", (output, message) => {
      expect(() => parseTaskRegistryOutput(output)).toThrow(message);
    });

    it("rejects output that isn't JSON", () => {
      expect(() => parseTaskRegistryOutput("WARNING: something")).toThrow();
    });
  });

  describe("readTaskRegistry", () => {
    it("runs one UTF-8 PowerShell lookup and returns the tasks", async () => {
      mockExecFileResponses(execFileMock, registryResponse([shellForgeTask("LanÃ§ar Horas")]));

      const snapshot = await readTaskRegistry();

      expect(snapshot).toEqual({ ok: true, tasks: [shellForgeTask("LanÃ§ar Horas")] });
      const [file, args, options] = execFileMock.mock.calls[0] as unknown as [
        string,
        string[],
        { encoding: string; windowsHide: boolean },
      ];
      expect(file).toBe("powershell");
      expect(args.slice(0, 3)).toEqual(["-NoProfile", "-NonInteractive", "-Command"]);
      expect(args[3]).toContain("UTF8Encoding");
      // One unreadable task is skipped; only a lookup with nothing but errors fails.
      expect(args[3]).toContain(
        "@(Get-ScheduledTask -ErrorAction SilentlyContinue -ErrorVariable listErrors)",
      );
      expect(args[3]).toContain(
        "if ($allTasks.Count -eq 0 -and $listErrors.Count -gt 0) { throw $listErrors[0] }",
      );
      expect(args[3]).toContain("} catch { }");
      expect(options).toMatchObject({ encoding: "utf8", windowsHide: true });
    });

    it("returns the PowerShell error output when the lookup fails", async () => {
      mockExecFileResponses(execFileMock, failedResponse("Command failed: long", "Access denied\r\n"));

      await expect(readTaskRegistry()).resolves.toEqual({ ok: false, error: "Access denied" });
    });

    it("returns the error message when the output can't be parsed", async () => {
      mockExecFileResponses(execFileMock, { stdout: "" });

      await expect(readTaskRegistry()).resolves.toEqual({
        ok: false,
        error: "Task Scheduler returned no output.",
      });
    });

    it("throws from readTaskRegistryOrThrow on failure", async () => {
      mockExecFileResponses(execFileMock, failedResponse("timeout"));

      await expect(readTaskRegistryOrThrow()).rejects.toThrow(
        "Could not read Windows Task Scheduler. timeout",
      );
    });

    it("returns the tasks from readTaskRegistryOrThrow on success", async () => {
      mockExecFileResponses(execFileMock, registryResponse([]));

      await expect(readTaskRegistryOrThrow()).resolves.toEqual([]);
    });
  });

  describe("status helpers", () => {
    const tasks = [
      shellForgeTask("Ready Task"),
      shellForgeTask("Off Task", "off", { state: "Disabled" }),
      shellForgeTask("Nested", "nested", { path: "\\Folder\\" }),
    ];

    it("finds root tasks case-insensitively", () => {
      expect(findRootTask(tasks, "ready task")?.name).toBe("Ready Task");
      expect(findRootTask(tasks, "Nested")).toBeUndefined();
    });

    it("maps snapshots to statuses", () => {
      const snapshot = { ok: true as const, tasks };
      expect(toRegistrationStatus(snapshot, "Ready Task")).toBe("registered");
      expect(toRegistrationStatus(snapshot, "Off Task")).toBe("disabled");
      expect(toRegistrationStatus(snapshot, "Missing")).toBe("notRegistered");
      expect(toRegistrationStatus({ ok: false, error: "x" }, "Ready Task")).toBe("unknown");
    });

    it("treats enabled and disabled tasks as registered", () => {
      expect(isRegisteredStatus("registered")).toBe(true);
      expect(isRegisteredStatus("disabled")).toBe(true);
      expect(isRegisteredStatus("notRegistered")).toBe(false);
      expect(isRegisteredStatus("unknown")).toBe(false);
    });
  });
});

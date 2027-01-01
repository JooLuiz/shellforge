import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveActionRunnerLauncher } from "./actionRunnerLauncher";
import { getRepoPaths, resolvePredefinedCommandBatPath } from "./repoPaths";

vi.mock("./repoPaths", () => ({
  getRepoPaths: vi.fn(),
  resolvePredefinedCommandBatPath: vi.fn(),
}));

describe("resolveActionRunnerLauncher", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getRepoPaths).mockReturnValue({
      userDataRoot: "/home/me/data",
      runtimeRoot: "/opt/sf",
      configPath: "/home/me/data/config/config.json",
      scheduledTasksDir: "/home/me/data/scheduled-tasks",
    });
    vi.mocked(resolvePredefinedCommandBatPath).mockReturnValue(
      "C:\\runtime\\commands\\action-runner\\action-runner.bat",
    );
  });

  it("starts the .bat through the shell on Windows", () => {
    const launcher = resolveActionRunnerLauncher("win32");

    expect(launcher).toEqual({
      command: "C:\\runtime\\commands\\action-runner\\action-runner.bat",
      cwd: "C:\\runtime\\commands\\action-runner",
      spawnOptions: { shell: true },
    });
    expect(launcher.spawnOptions).not.toHaveProperty("detached");
    expect(resolvePredefinedCommandBatPath).toHaveBeenCalledWith("action-runner");
  });

  it("starts action-runner.sh directly and detached elsewhere", () => {
    expect(resolveActionRunnerLauncher("linux")).toEqual({
      command: "/opt/sf/commands/action-runner/action-runner.sh",
      cwd: "/opt/sf/commands/action-runner",
      spawnOptions: { shell: false, detached: true },
    });
    expect(resolvePredefinedCommandBatPath).not.toHaveBeenCalled();
  });

  it("uses the current platform by default", () => {
    const expectedShell = process.platform === "win32";
    expect(resolveActionRunnerLauncher().spawnOptions.shell).toBe(expectedShell);
  });
});

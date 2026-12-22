import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { RunOutputChunk } from "../../shared/types";
import { readConfig } from "./configService";
import { stopRun } from "./customActionRuns";
import { getRepoPaths, resolvePredefinedCommandBatPath } from "./repoPaths";
import { runCustomAction } from "./customActionsService";

// Runs the real action runner (cmd.exe -> action-runner.bat -> node) against a scratch data folder.
vi.mock("./configService", () => ({ readConfig: vi.fn() }));
vi.mock("./repoPaths", () => ({ getRepoPaths: vi.fn(), resolvePredefinedCommandBatPath: vi.fn() }));

const ACTION_RUNNER_BAT = path.resolve(__dirname, "../../../../commands/action-runner/action-runner.bat");

function nodeCommand(script: string): string {
  return `node -e "${script}"`;
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function waitFor(check: () => boolean, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error("Timed out waiting for condition.");
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

describe.runIf(process.platform === "win32")("customActionsService with the real action runner", () => {
  let userDataRoot: string;
  let pidFile: string;

  beforeAll(() => {
    userDataRoot = fs.mkdtempSync(path.join(os.tmpdir(), "shellforge-run-live-"));
    pidFile = path.join(userDataRoot, "slow.pid").replace(/\\/g, "/");
    const actionRunner = {
      live: {
        steps: [
          {
            action: "shell",
            liveOutput: true,
            command: nodeCommand(
              "let i=0;const t=setInterval(()=>{console.log('tick '+i);if(++i===3)clearInterval(t)},400)",
            ),
          },
        ],
      },
      slow: {
        steps: [
          {
            action: "shell",
            liveOutput: true,
            command: nodeCommand(
              `require('fs').writeFileSync('${pidFile}',String(process.pid));setInterval(()=>console.log('alive'),200)`,
            ),
          },
        ],
      },
      fail: { steps: [{ action: "shell", command: "exit 3" }] },
    };
    fs.mkdirSync(path.join(userDataRoot, "config"));
    fs.mkdirSync(path.join(userDataRoot, "scheduled-tasks"));
    fs.writeFileSync(
      path.join(userDataRoot, "config", "config.json"),
      JSON.stringify({ actionRunner, ui: { predefinedCommands: {}, customActions: {} } }),
    );
    vi.mocked(readConfig).mockReturnValue({ actionRunner } as unknown as ReturnType<typeof readConfig>);
    vi.mocked(getRepoPaths).mockReturnValue({
      userDataRoot,
      runtimeRoot: userDataRoot,
      configPath: path.join(userDataRoot, "config", "config.json"),
      scheduledTasksDir: path.join(userDataRoot, "scheduled-tasks"),
    });
    vi.mocked(resolvePredefinedCommandBatPath).mockReturnValue(ACTION_RUNNER_BAT);
  });

  afterAll(() => {
    fs.rmSync(userDataRoot, { recursive: true, force: true });
  });

  it("delivers liveOutput lines while the action is still running", async () => {
    const arrivals: { at: number; chunks: RunOutputChunk[] }[] = [];
    const result = await runCustomAction(
      { runId: "it-live", actionName: "live", args: {} },
      { onOutput: (chunks) => arrivals.push({ at: Date.now(), chunks }) },
    );
    const finishedAt = Date.now();

    expect(result).toEqual({ status: "success", exitCode: 0 });
    const tickArrivals = arrivals.filter(({ chunks }) => chunks.some((chunk) => chunk.text.includes("tick 0")));
    expect(tickArrivals).toHaveLength(1);
    expect(finishedAt - tickArrivals[0].at).toBeGreaterThan(400);
    const allText = arrivals.flatMap(({ chunks }) => chunks.map((chunk) => chunk.text)).join("");
    expect(allText).toContain("shell stdout: tick 2");
  }, 60000);

  it("stops the whole process tree", async () => {
    fs.rmSync(pidFile, { force: true });
    const runPromise = runCustomAction({ runId: "it-stop", actionName: "slow", args: {} });
    await waitFor(() => fs.existsSync(pidFile) && fs.readFileSync(pidFile, "utf8").length > 0, 40000);
    const stepPid = Number(fs.readFileSync(pidFile, "utf8"));
    expect(isProcessAlive(stepPid)).toBe(true);

    await expect(stopRun("it-stop")).resolves.toBe(true);
    const result = await runPromise;

    expect(result.status).toBe("stopped");
    await waitFor(() => !isProcessAlive(stepPid), 5000);
  }, 60000);

  it("reports a failing action with its error on stderr", async () => {
    const chunks: RunOutputChunk[] = [];
    const result = await runCustomAction(
      { runId: "it-fail", actionName: "fail", args: {} },
      { onOutput: (batch) => chunks.push(...batch) },
    );

    expect(result).toEqual({ status: "failed", exitCode: 1 });
    expect(chunks.some((chunk) => chunk.stream === "stderr" && chunk.text.includes("[ERROR]"))).toBe(true);
  }, 60000);
});

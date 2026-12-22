import { ipcMain } from "electron";
import type { RunCustomActionInput, RunOutputEvent } from "../../shared/types";
import { IPC_CHANNELS } from "./channels";
import { watchRunOwner } from "./runOwnerWatch";
import { runCustomAction } from "../services/customActionsService";
import { stopRun } from "../services/customActionRuns";

export function registerCustomActionsIpcHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.customActionsRun, (event, input: RunCustomActionInput) => {
    const { sender } = event;
    const runId = input?.runId;
    let isOwnerGone = false;
    // When the window closes, crashes or reloads, the page that started the run can't show
    // or stop it anymore, so stop it.
    const stopWatchingOwner = watchRunOwner(sender, () => {
      isOwnerGone = true;
      if (typeof runId === "string") {
        void stopRun(runId);
      }
    });

    return runCustomAction(input, {
      onOutput: (chunks) => {
        if (isOwnerGone || sender.isDestroyed()) {
          return;
        }
        const outputEvent: RunOutputEvent = { runId, chunks };
        sender.send(IPC_CHANNELS.customActionsOutput, outputEvent);
      },
    }).finally(stopWatchingOwner);
  });

  ipcMain.handle(IPC_CHANNELS.customActionsStop, async (_event, runId: unknown) => {
    if (typeof runId !== "string" || runId.length === 0) {
      return false;
    }
    return stopRun(runId);
  });
}

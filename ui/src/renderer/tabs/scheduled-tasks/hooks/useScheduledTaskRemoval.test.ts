/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  SCHEDULED_TASK_STILL_REGISTERED_ERROR,
  SCHEDULED_TASK_UNREGISTER_ADMIN_REQUIRED_ERROR,
} from "../../../../shared/scheduledTaskMessages";
import type { ScheduledTaskRecord } from "../../../../shared/types";
import { useScheduledTaskActions } from "./useScheduledTaskActions";
import { useScheduledTaskDelete } from "./useScheduledTaskDelete";

function buildTaskRecord(overrides: Partial<ScheduledTaskRecord>): ScheduledTaskRecord {
  return {
    fileName: "setup-x-task.ps1",
    actionName: "X",
    triggerTimes: ["08:00"],
    weekdays: ["Monday"],
    command: "x",
    isEnabled: false,
    registrationStatus: "unknown",
    ...overrides,
  };
}

const toggleErrorMessages = {
  adminRequiredErrorMessage: "toggle admin",
  invalidActionNameMessage: "invalid",
  toggleFailedMessage: "toggle failed",
  toggleRegistrationFailedMessage: "registration failed",
  stillRegisteredMessage: "still registered",
};
const removalErrorMessages = { adminRequiredMessage: "remove admin", stillRegisteredMessage: "still registered" };

describe("scheduled task removal hooks", () => {
  const api = {
    delete: vi.fn(async () => undefined),
    removeLeftover: vi.fn(async () => undefined),
    toggle: vi.fn(async () => undefined),
  };
  const refreshScheduledTasks = vi.fn(async () => undefined);
  const setErrorMessage = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    window.api = { scheduledTasks: api } as unknown as typeof window.api;
  });

  function renderActions() {
    return renderHook(() =>
      useScheduledTaskActions({ refreshScheduledTasks, setErrorMessage, toggleErrorMessages, removalErrorMessages }),
    ).result;
  }

  describe("useScheduledTaskActions", () => {
    it("deletes with the chosen options and refreshes", async () => {
      const result = renderActions();

      await expect(result.current.deleteScheduledTask("a.ps1", { unregister: true })).resolves.toBe(true);
      expect(api.delete).toHaveBeenCalledWith("a.ps1", { unregister: true });
      expect(refreshScheduledTasks).toHaveBeenCalledTimes(1);
    });

    it("still reports success when only the reload fails", async () => {
      refreshScheduledTasks.mockRejectedValueOnce(new Error("reload failed"));
      const result = renderActions();

      await expect(result.current.removeLeftoverTask("Old")).resolves.toBe(true);
      expect(api.removeLeftover).toHaveBeenCalledWith("Old");
      expect(setErrorMessage).not.toHaveBeenCalledWith("reload failed");
    });

    it.each([
      [new Error(SCHEDULED_TASK_UNREGISTER_ADMIN_REQUIRED_ERROR), "remove admin"],
      [new Error(SCHEDULED_TASK_STILL_REGISTERED_ERROR), "still registered"],
      [new Error("other"), "other"],
      ["not an error", "Unknown remove error"],
    ])("maps removal failure %#", async (error, message) => {
      api.removeLeftover.mockRejectedValueOnce(error);
      const result = renderActions();

      await expect(result.current.removeLeftoverTask("Old")).resolves.toBe(false);
      expect(setErrorMessage).toHaveBeenLastCalledWith(message);
      expect(refreshScheduledTasks).not.toHaveBeenCalled();
    });

    it("refreshes after a failed toggle so the row shows the real state", async () => {
      api.toggle.mockRejectedValueOnce(new Error(SCHEDULED_TASK_STILL_REGISTERED_ERROR));
      const result = renderActions();

      await act(async () => {
        await result.current.toggleTask("a.ps1", false);
      });

      expect(setErrorMessage).toHaveBeenLastCalledWith("still registered");
      expect(refreshScheduledTasks).toHaveBeenCalledTimes(1);
      expect(result.current.togglingTaskNames).toEqual([]);
    });
  });

  describe("useScheduledTaskDelete", () => {
    const tasks = [
      buildTaskRecord({ fileName: "on.ps1", registrationStatus: "registered" }),
      buildTaskRecord({ fileName: "paused.ps1", registrationStatus: "disabled" }),
      buildTaskRecord({ fileName: "off.ps1", registrationStatus: "notRegistered" }),
      buildTaskRecord({ fileName: "unknown.ps1", registrationStatus: "unknown" }),
      buildTaskRecord({ fileName: "broken.ps1", taskName: "Broken", parseError: "bad" }),
      buildTaskRecord({ fileName: "nameless.ps1", parseError: "bad" }),
    ];

    function renderDelete(canManageTasks = true) {
      const deleteScheduledTask = vi.fn(async () => true);
      const { result } = renderHook(() => useScheduledTaskDelete({ canManageTasks, deleteScheduledTask, tasks }));
      return { result, deleteScheduledTask };
    }

    it("offers and applies unregister for registered tasks", async () => {
      const { result, deleteScheduledTask } = renderDelete();

      act(() => result.current.openDeleteModal("on.ps1", "On"));
      expect(result.current.offersUnregister).toBe(true);
      expect(result.current.isStatusUnknown).toBe(false);
      expect(result.current.unregister).toBe(true);

      await act(async () => {
        await result.current.confirmDelete();
      });
      expect(deleteScheduledTask).toHaveBeenCalledWith("on.ps1", { unregister: true });
    });

    it("keeps the Windows task when the user unchecks the option", async () => {
      const { result, deleteScheduledTask } = renderDelete();

      act(() => result.current.openDeleteModal("paused.ps1"));
      expect(result.current.offersUnregister).toBe(true);
      act(() => result.current.setUnregister(false));
      await act(async () => {
        await result.current.confirmDelete();
      });

      expect(deleteScheduledTask).toHaveBeenCalledWith("paused.ps1", { unregister: false });
    });

    it.each(["unknown.ps1", "broken.ps1"])(
      "offers unregister for %s when Task Scheduler couldn't be read",
      async (fileName) => {
        const { result, deleteScheduledTask } = renderDelete();

        act(() => result.current.openDeleteModal(fileName));
        expect(result.current.offersUnregister).toBe(true);
        expect(result.current.isStatusUnknown).toBe(true);
        await act(async () => {
          await result.current.confirmDelete();
        });

        expect(deleteScheduledTask).toHaveBeenCalledWith(fileName, { unregister: true });
      },
    );

    it("doesn't offer unregister for an unknown script without a task name", async () => {
      const { result, deleteScheduledTask } = renderDelete();

      act(() => result.current.openDeleteModal("nameless.ps1"));
      expect(result.current.offersUnregister).toBe(false);
      await act(async () => {
        await result.current.confirmDelete();
      });

      expect(deleteScheduledTask).toHaveBeenCalledWith("nameless.ps1", { unregister: false });
    });

    it("resets the choice when the modal opens again", () => {
      const { result } = renderDelete();

      act(() => result.current.openDeleteModal("on.ps1"));
      act(() => result.current.setUnregister(false));
      act(() => result.current.closeDeleteModal());
      act(() => result.current.openDeleteModal("on.ps1"));

      expect(result.current.unregister).toBe(true);
    });

    it("doesn't offer or apply unregister for unregistered tasks or without admin rights", async () => {
      const { result, deleteScheduledTask } = renderDelete();
      expect(result.current.offersUnregister).toBe(false);

      act(() => result.current.openDeleteModal("off.ps1"));
      expect(result.current.offersUnregister).toBe(false);
      await act(async () => {
        await result.current.confirmDelete();
      });
      expect(deleteScheduledTask).toHaveBeenCalledWith("off.ps1", { unregister: false });

      const withoutAdmin = renderDelete(false);
      act(() => withoutAdmin.result.current.openDeleteModal("on.ps1"));
      await act(async () => {
        await withoutAdmin.result.current.confirmDelete();
      });
      expect(withoutAdmin.deleteScheduledTask).toHaveBeenCalledWith("on.ps1", { unregister: false });
    });
  });
});

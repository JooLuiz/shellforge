// @vitest-environment happy-dom
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ScheduledTaskRegistrationStatus } from "../../../../shared/types";
import { I18nProvider } from "../../../i18n";
import { LeftoverScheduledTasksSection } from "./LeftoverScheduledTasksSection";
import { ScheduledTaskDeleteOptions } from "./ScheduledTaskDeleteOptions";
import { ScheduledTasksStatusBar } from "./ScheduledTasksStatusBar";
import { ScheduledTaskStatusBadge } from "./ScheduledTaskStatusBadge";

function renderWithI18n(node: ReactNode): ReturnType<typeof render> {
  return render(<I18nProvider>{node}</I18nProvider>);
}

const KEEP_WARNING =
  "If you only delete the script, the Windows task keeps running and is listed under Windows tasks without a ShellForge script.";

const UNKNOWN_NOTE =
  "Couldn't check Task Scheduler. If this task is registered there, it will be removed too.";

describe("scheduled task registration UI", () => {
  beforeEach(() => {
    localStorage.setItem("shell-forge-locale", "en");
  });

  describe("ScheduledTaskStatusBadge", () => {
    it("shows nothing for a registered task", () => {
      const { container } = renderWithI18n(<ScheduledTaskStatusBadge status="registered" />);
      expect(container.textContent).toBe("");
    });

    it.each<[ScheduledTaskRegistrationStatus, string, string]>([
      ["notRegistered", "Not registered", "so it doesn't run. Turn it on to register it."],
      ["disabled", "Disabled in Task Scheduler", "turned off in Windows Task Scheduler"],
      ["unknown", "Status unknown", "couldn't check this task"],
    ])("labels %s tasks", (status, label, hint) => {
      renderWithI18n(<ScheduledTaskStatusBadge status={status} />);

      const badge = screen.getByRole("status");
      expect(badge.textContent).toBe(label);
      expect(badge.getAttribute("title")).toContain(hint);
      expect(badge.className).toContain(`scheduled-task-status-badge--${status}`);
    });
  });

  describe("ScheduledTaskDeleteOptions", () => {
    it("asks to remove the task from Task Scheduler, checked by default", () => {
      const onUnregisterChange = vi.fn();
      renderWithI18n(
        <ScheduledTaskDeleteOptions
          canManageTasks={true}
          isDeleting={false}
          onUnregisterChange={onUnregisterChange}
          unregister={true}
        />,
      );

      const checkbox = screen.getByRole("checkbox", { name: "Also remove it from Windows Task Scheduler" });
      expect((checkbox as HTMLInputElement).checked).toBe(true);
      expect(screen.queryByText(KEEP_WARNING)).toBeNull();
      expect(screen.queryByText(UNKNOWN_NOTE)).toBeNull();

      fireEvent.click(checkbox);
      expect(onUnregisterChange).toHaveBeenCalledWith(false);
    });

    it("explains the choice when Task Scheduler couldn't be checked", () => {
      renderWithI18n(
        <ScheduledTaskDeleteOptions
          canManageTasks={true}
          isDeleting={false}
          onUnregisterChange={vi.fn()}
          statusUnknown={true}
          unregister={true}
        />,
      );

      expect(screen.getByText(UNKNOWN_NOTE)).toBeTruthy();
    });

    it("warns that the task keeps running when unchecked", () => {
      renderWithI18n(
        <ScheduledTaskDeleteOptions
          canManageTasks={true}
          isDeleting={false}
          onUnregisterChange={vi.fn()}
          unregister={false}
        />,
      );

      expect(screen.getByText(KEEP_WARNING)).toBeTruthy();
    });

    it("is disabled and unchecked without administrator rights", () => {
      renderWithI18n(
        <ScheduledTaskDeleteOptions
          canManageTasks={false}
          isDeleting={false}
          onUnregisterChange={vi.fn()}
          unregister={true}
        />,
      );

      const checkbox = screen.getByRole("checkbox") as HTMLInputElement;
      expect(checkbox.checked).toBe(false);
      expect(checkbox.disabled).toBe(true);
      expect(screen.getByText(/Run ShellForge as administrator to remove it from Task Scheduler/)).toBeTruthy();
    });
  });

  describe("LeftoverScheduledTasksSection", () => {
    const leftoverTasks = [{ taskName: "LanÃ§ar Horas", state: "Ready", command: "restart" }];

    it("renders nothing without leftovers", () => {
      const { container } = renderWithI18n(
        <LeftoverScheduledTasksSection canManageTasks={true} leftoverTasks={[]} onRequestRemove={vi.fn()} />,
      );
      expect(container.textContent).toBe("");
    });

    it("lists leftovers and requests their removal", () => {
      const onRequestRemove = vi.fn();
      renderWithI18n(
        <LeftoverScheduledTasksSection
          canManageTasks={true}
          leftoverTasks={leftoverTasks}
          onRequestRemove={onRequestRemove}
        />,
      );

      expect(screen.getByRole("heading", { name: "Windows tasks without a ShellForge script" })).toBeTruthy();
      expect(screen.getByText("LanÃ§ar Horas")).toBeTruthy();
      expect(screen.getByText("State: Ready")).toBeTruthy();
      expect(screen.getByText("restart")).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: "Remove from Task Scheduler" }));
      expect(onRequestRemove).toHaveBeenCalledWith("LanÃ§ar Horas");
    });

    it("disables removal without administrator rights", () => {
      renderWithI18n(
        <LeftoverScheduledTasksSection
          canManageTasks={false}
          leftoverTasks={leftoverTasks}
          onRequestRemove={vi.fn()}
        />,
      );

      const button = screen.getByRole("button", { name: "Remove from Task Scheduler" }) as HTMLButtonElement;
      expect(button.disabled).toBe(true);
      expect(screen.getByText("Run ShellForge as administrator to remove these tasks.")).toBeTruthy();
    });
  });

  describe("ScheduledTasksStatusBar", () => {
    it("refreshes on click and shows the lookup error", () => {
      const onRefresh = vi.fn();
      renderWithI18n(
        <ScheduledTasksStatusBar isRefreshing={false} onRefresh={onRefresh} registryError="Could not read. x" />,
      );

      expect(screen.getByRole("alert").textContent).toContain("Could not read. x");
      fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });

    it("disables the button while refreshing", () => {
      renderWithI18n(<ScheduledTasksStatusBar isRefreshing={true} onRefresh={vi.fn()} />);

      expect(screen.queryByRole("alert")).toBeNull();
      expect((screen.getByRole("button", { name: "Refreshing..." }) as HTMLButtonElement).disabled).toBe(true);
    });
  });
});

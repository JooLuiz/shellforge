import { describe, expect, it } from "vitest";
import type { ScheduledTaskRecord } from "../../../../shared/types";
import { filterLeftoverTasks, filterScheduledTasks } from "./scheduledTaskSearch";

describe("filterScheduledTasks", () => {
  const scheduledTasks: ScheduledTaskRecord[] = [
    {
      fileName: "setup-clockify.ps1",
      actionName: "clockify-task",
      triggerTimes: ["09:00"],
      weekdays: ["Monday"],
      command: "clockify-login",
      isEnabled: true,
      registrationStatus: "registered",
    },
    {
      fileName: "setup-message.ps1",
      actionName: "message-task",
      triggerTimes: ["18:30"],
      weekdays: ["Friday"],
      command: "send-message",
      isEnabled: false,
      registrationStatus: "notRegistered",
    },
  ];

  // Scenario: scheduled tasks tab search by command value.
  // Expected: only tasks whose command matches the query are returned.
  it("matches scheduled task commands during search", () => {
    const filteredTasks = filterScheduledTasks(scheduledTasks, "send-message");

    expect(filteredTasks).toHaveLength(1);
    expect(filteredTasks[0]?.actionName).toBe("message-task");
  });

  it("returns all tasks when the search query is empty", () => {
    expect(filterScheduledTasks(scheduledTasks, "  ")).toEqual(scheduledTasks);
  });
});

describe("filterLeftoverTasks", () => {
  const leftoverTasks = [
    { taskName: "Old Report", state: "Ready", command: "send-report" },
    { taskName: "Restart PC", state: "Disabled", command: "restart" },
  ];

  it("returns every task for an empty query", () => {
    expect(filterLeftoverTasks(leftoverTasks, "  ")).toBe(leftoverTasks);
  });

  it("matches the task name or the command, ignoring case", () => {
    expect(filterLeftoverTasks(leftoverTasks, "REPORT")).toEqual([leftoverTasks[0]]);
    expect(filterLeftoverTasks(leftoverTasks, "restart")).toEqual([leftoverTasks[1]]);
    expect(filterLeftoverTasks(leftoverTasks, "nothing")).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { parseScheduledTaskContent, readTaskNameFromContent } from "./ps1Parser";

describe("readTaskNameFromContent", () => {
  it("reads the task name even when the rest of the script is broken", () => {
    const content = ["# broken", '$TaskName = "Broken Task"', ""].join("\r\n");

    expect(readTaskNameFromContent(content)).toBe("Broken Task");
    expect(() => parseScheduledTaskContent("x.ps1", content)).toThrow();
  });

  it("returns undefined without a $TaskName assignment", () => {
    expect(readTaskNameFromContent("# nothing here")).toBeUndefined();
  });
});

describe("parseScheduledTaskContent", () => {
  it("parses scheduled task script fields", () => {
    const content = [
      "# managed by ShellForge UI",
      '$TaskName = "SampleAction"',
      '$triggerTimes = @("23:00")',
      "$weekdays = @(",
      "    [System.DayOfWeek]::Monday,",
      "    [System.DayOfWeek]::Tuesday,",
      "    [System.DayOfWeek]::Wednesday,",
      "    [System.DayOfWeek]::Thursday,",
      "    [System.DayOfWeek]::Friday",
      ")",
      '$actionArguments = "-NoProfile -ExecutionPolicy Bypass -Command `". \'$profilePath\'; sample-action`""',
    ].join("\r\n");

    const parsedTask = parseScheduledTaskContent("setup-sample-action-task.ps1", content);

    expect(parsedTask.actionName).toBe("SampleAction");
    expect(parsedTask.triggerTimes).toEqual(["23:00"]);
    expect(parsedTask.weekdays).toEqual(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
    expect(parsedTask.command).toBe("sample-action");
  });

  it("parses scheduled command metadata comment when present", () => {
    const content = [
      "# managed by ShellForge UI",
      '# shellforge:scheduledCommandV1 {"version":1,"kind":"customActionAlias","alias":"sample-action","actionName":"SampleAction","verbose":true,"actionArgs":{"taskId":"ABC"}}',
      '$TaskName = "SampleAction"',
      '$triggerTimes = @("23:00")',
      "$weekdays = @(",
      "    [System.DayOfWeek]::Monday",
      ")",
      '$actionArguments = "-NoProfile -ExecutionPolicy Bypass -Command `". \'$profilePath\'; sample-action -v --arg.taskId=ABC`""',
    ].join("\r\n");

    const parsedTask = parseScheduledTaskContent("setup-sample-action-task.ps1", content);

    expect(parsedTask.commandMetadata).toEqual({
      version: 1,
      kind: "customActionAlias",
      alias: "sample-action",
      actionName: "SampleAction",
      verbose: true,
      actionArgs: { taskId: "ABC" },
    });
  });
});

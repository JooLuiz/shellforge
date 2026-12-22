import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppConfig, ScheduledTaskInput } from "../../shared/types";
import { readConfig } from "./configService";
import { validateScheduledTaskInput } from "./scheduledTaskInputValidation";

vi.mock("./configService", () => ({
  readConfig: vi.fn(),
}));

const VALID_INPUT: ScheduledTaskInput = {
  actionName: "BaterPonto",
  triggerTimes: ["08:00", "23:59"],
  weekdays: ["Monday"],
  command: "bater-ponto",
};

const CONFIG = {
  actionRunner: {
    "fetch-report": {
      steps: [{ action: "getArguments", required: ["month"] }],
    },
  },
  ui: {
    predefinedCommands: {},
    customActions: {
      "fetch-report": { availableOnCLI: true, favorite: false, aliases: ["fetch-report"] },
    },
  },
} as unknown as AppConfig;

describe("validateScheduledTaskInput", () => {
  beforeEach(() => {
    vi.mocked(readConfig).mockReturnValue(CONFIG);
  });

  it("accepts a valid task", () => {
    expect(() => validateScheduledTaskInput(VALID_INPUT)).not.toThrow();
  });

  it.each<[string, Partial<ScheduledTaskInput>, string]>([
    ["an empty name", { actionName: "  " }, "Action name cannot be empty."],
    ["a non-ASCII name", { actionName: "Lançar" }, "ASCII letters"],
    ["no trigger times", { triggerTimes: [] }, "Provide at least one trigger time."],
    ["a bad trigger time", { triggerTimes: ["24:00"] }, "Trigger times must be formatted as HH:mm."],
    ["no weekdays", { weekdays: [] }, "Provide at least one weekday."],
    ["an empty command", { command: " " }, "Command cannot be empty."],
  ])("rejects %s", (_label, overrides, message) => {
    expect(() => validateScheduledTaskInput({ ...VALID_INPUT, ...overrides })).toThrow(message);
  });

  it("checks required arguments of a custom action alias", () => {
    const aliasInput: ScheduledTaskInput = {
      ...VALID_INPUT,
      command: "fetch-report",
      commandMetadata: {
        version: 1,
        kind: "customActionAlias",
        alias: "fetch-report",
        actionName: "fetch-report",
        actionArgs: {},
      },
    };

    expect(() => validateScheduledTaskInput(aliasInput)).toThrow(
      'Provide a value for required argument "month".',
    );
    expect(() =>
      validateScheduledTaskInput({
        ...aliasInput,
        command: "fetch-report month=12",
        commandMetadata: { ...aliasInput.commandMetadata!, actionArgs: { month: "12" } },
      }),
    ).not.toThrow();
  });
});

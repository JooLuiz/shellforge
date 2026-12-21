import { collectActionArgumentSchema } from "../../shared/actionArgumentSchema";
import {
  buildAliasToActionMap,
  parseScheduledCommandDraft,
  validateScheduledCommandDraft,
} from "../../shared/scheduledTaskCommand";
import { validateScheduledTaskActionName } from "../../shared/scheduledTaskActionName";
import type { ScheduledTaskInput } from "../../shared/types";
import { readConfig } from "./configService";

function validateTime(timeValue: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(timeValue);
}

export function validateScheduledTaskInput(input: ScheduledTaskInput): void {
  if (input.actionName.trim().length === 0) {
    throw new Error("Action name cannot be empty.");
  }

  const actionNameValidationError = validateScheduledTaskActionName(input.actionName);
  if (actionNameValidationError) {
    throw new Error(actionNameValidationError);
  }

  if (input.triggerTimes.length === 0) {
    throw new Error("Provide at least one trigger time.");
  }

  if (!input.triggerTimes.every(validateTime)) {
    throw new Error("Trigger times must be formatted as HH:mm.");
  }

  if (input.weekdays.length === 0) {
    throw new Error("Provide at least one weekday.");
  }

  if (input.command.trim().length === 0) {
    throw new Error("Command cannot be empty.");
  }

  const appConfig = readConfig();
  const aliasMap = buildAliasToActionMap(appConfig.ui.customActions);
  const commandDraft = parseScheduledCommandDraft(
    input.command,
    input.commandMetadata ?? null,
    aliasMap,
  );
  const schema =
    commandDraft.actionName && appConfig.actionRunner[commandDraft.actionName]
      ? collectActionArgumentSchema(appConfig.actionRunner[commandDraft.actionName])
      : null;
  const commandValidationError = validateScheduledCommandDraft(commandDraft, schema);
  if (commandValidationError) {
    throw new Error(commandValidationError);
  }
}

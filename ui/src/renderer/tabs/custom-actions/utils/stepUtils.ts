import type { ActionConfig, ActionStep } from "../../../../shared/types";
import type { FieldType } from "../types";

export function isActionStep(value: unknown): value is ActionStep {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const typedValue = value as { action?: unknown };
  return typeof typedValue.action === "string";
}

export function cloneActionConfig(actionConfig: ActionConfig): ActionConfig {
  return JSON.parse(JSON.stringify(actionConfig)) as ActionConfig;
}

export function getActionSteps(actionConfig: ActionConfig): ActionStep[] {
  if (!Array.isArray(actionConfig.steps)) {
    return [];
  }
  return actionConfig.steps.filter(isActionStep).map((step) => ({ ...step }));
}

export function createEmptyStep(actionType: string): ActionStep {
  const baseStep: ActionStep = { action: actionType };
  switch (actionType) {
    case "navigate":
      return { ...baseStep, url: "" };
    case "type":
      return { ...baseStep, selector: "", value: "" };
    case "click":
      return { ...baseStep, selector: "" };
    case "wait":
      return { ...baseStep, ms: 1000 };
    case "waitForPageState":
      return { ...baseStep, selector: "" };
    case "forEachElement":
      return { ...baseStep, selector: "", steps: [] };
    case "forEach":
      return { ...baseStep, list: [], steps: [] };
    case "while":
      return { ...baseStep, left: "", operator: "eq", right: "", steps: [] };
    case "apiRequest":
      return { ...baseStep, method: "GET", url: "" };
    case "setVariable":
      return { ...baseStep, source: "", storeAs: "" };
    case "shell":
      return { ...baseStep, command: "" };
    case "getArguments":
      return { ...baseStep, required: [] };
    case "invokeAction":
      return { ...baseStep, name: "" };
    case "tryCatch":
      return { ...baseStep, try: [] };
    case "ifElse":
      return { ...baseStep, left: "", operator: "eq", right: "", then: [], else: [] };
    case "writeFile":
      return { ...baseStep, path: "", content: "" };
    case "readFile":
      return { ...baseStep, path: "", format: "text", storeAs: "" };
    case "listPaths":
      return { ...baseStep, path: "", pattern: "*", storeAs: "" };
    case "copyPath":
      return { ...baseStep, from: "", to: "" };
    case "deletePath":
    case "createDir":
      return { ...baseStep, path: "" };
    case "transform":
      return { ...baseStep, expression: "", storeAs: "" };
    case "log":
      return { ...baseStep, message: "" };
    default:
      return baseStep;
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function updateStepValue(
  step: ActionStep,
  key: string,
  fieldType: FieldType,
  rawValue: string,
  removeWhenEmpty = false,
): ActionStep {
  // The blank option of an optional select, or an emptied optional field, means "unset":
  // drop the key instead of storing "" (or 0 for numbers).
  const isUnset = (fieldType === "select" && rawValue === "") || (removeWhenEmpty && rawValue.trim() === "");
  if (isUnset) {
    const stepWithoutKey = { ...step };
    delete stepWithoutKey[key];
    return stepWithoutKey;
  }

  if (fieldType === "string" || fieldType === "select") {
    return { ...step, [key]: rawValue };
  }

  if (fieldType === "number") {
    const numericValue = Number(rawValue);
    return { ...step, [key]: Number.isNaN(numericValue) ? 0 : numericValue };
  }

  if (fieldType === "boolean") {
    return { ...step, [key]: rawValue === "true" };
  }

  if (fieldType === "stringArray") {
    const stringArray = rawValue
      .split(",")
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);
    return { ...step, [key]: stringArray };
  }

  if (fieldType === "object") {
    try {
      const parsedObject = JSON.parse(rawValue) as unknown;
      if (
        typeof parsedObject === "object" &&
        parsedObject !== null &&
        !Array.isArray(parsedObject)
      ) {
        return { ...step, [key]: parsedObject };
      }
      return step;
    } catch {
      return step;
    }
  }

  try {
    return { ...step, [key]: JSON.parse(rawValue) as unknown };
  } catch {
    return step;
  }
}

export function parseLooseValue(rawValue: string): unknown {
  const trimmedValue = rawValue.trim();
  if (trimmedValue.length === 0) {
    return "";
  }
  try {
    return JSON.parse(trimmedValue) as unknown;
  } catch {
    return rawValue;
  }
}

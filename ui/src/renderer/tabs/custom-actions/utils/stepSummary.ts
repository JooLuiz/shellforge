import type { ActionStep } from "../../../../shared/types";
import { isRecord } from "./stepUtils";

/** One-line step summaries shown on the flow nodes. */

function hasConfiguredStorageObject(value: unknown): boolean {
  return isRecord(value) && Object.keys(value).length > 0;
}

function hasConfiguredCookies(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0;
}

export function formatSetWebStorageSummary(step: ActionStep): string {
  const storageTargets: string[] = [];

  if (hasConfiguredStorageObject(step.localStorage)) {
    storageTargets.push("localStorage");
  }
  if (hasConfiguredStorageObject(step.sessionStorage)) {
    storageTargets.push("sessionStorage");
  }
  if (hasConfiguredCookies(step.cookies)) {
    storageTargets.push("cookies");
  }

  if (storageTargets.length === 0) {
    return "";
  }
  if (storageTargets.length === 1) {
    return storageTargets[0];
  }
  if (storageTargets.length === 2) {
    return `${storageTargets[0]} and ${storageTargets[1]}`;
  }

  return `${storageTargets.slice(0, -1).join(", ")} and ${storageTargets[storageTargets.length - 1]}`;
}

const EXPRESSION_SUMMARY_MAX_LENGTH = 40;

/** One-line, shortened form of a transform expression for flow node summaries. */
function summarizeExpression(expression: unknown): string {
  const singleLine = String(expression ?? "").replace(/\s+/g, " ").trim();
  return singleLine.length > EXPRESSION_SUMMARY_MAX_LENGTH
    ? `${singleLine.slice(0, EXPRESSION_SUMMARY_MAX_LENGTH - 1)}…`
    : singleLine;
}

export function summarizeStep(step: ActionStep): string {
  switch (step.action) {
    case "navigate":
      return `url: ${String(step.url ?? "")}`;
    case "type":
      return `value: ${String(step.value ?? "")}`;
    case "click":
      return `selector: ${String(step.selector ?? "")}`;
    case "wait":
      return `${String(step.ms ?? "")}ms`;
    case "waitForPageState":
      if (typeof step.selector === "string" && step.selector.length > 0) {
        return `selector: ${step.selector}`;
      }
      if (typeof step.urlContains === "string" && step.urlContains.length > 0) {
        return `urlContains: ${step.urlContains}`;
      }
      if (step.waitForLoading === true) {
        return "loading overlay";
      }
      return "page state";
    case "apiRequest":
      return `${String(step.method ?? "GET")} ${String(step.url ?? "")}`;
    case "shell":
      return String(step.command ?? "");
    case "setVariable":
      return `${String(step.source ?? "")} -> ${String(step.storeAs ?? "")}`;
    case "closeBrowser":
    case "getArguments":
      return "";
    case "setWebStorage":
      return formatSetWebStorageSummary(step);
    case "invokeAction":
      return `action: ${String(step.name ?? "")}`;
    case "forEachElement":
      return `selector: ${String(step.selector ?? "")}`;
    case "forEach": {
      const iterationSummary = Array.isArray(step.list)
        ? `list: ${step.list.length} item(s)`
        : `count: ${String(step.count ?? "")}`;
      return step.continueOnError === true ? `${iterationSummary}, continue on error` : iterationSummary;
    }
    case "fail":
      return typeof step.message === "string" && step.message.length > 0
        ? `message: ${step.message}`
        : "fail";
    case "log":
      return `[${String(step.level ?? "info")}] ${String(step.message ?? "")}`;
    case "tryCatch":
      return "try/catch block";
    case "ifElse":
      return formatIfElseSummary(step);
    case "while":
      return formatWhileSummary(step);
    case "break":
      return "exit loop";
    case "continue":
      return "next iteration";
    case "writeFile":
      return `${step.append === true ? "append" : "path"}: ${String(step.path ?? "")}`;
    case "listPaths":
      return `${String(step.pattern || "*")} in ${String(step.path ?? "")} -> ${String(step.storeAs ?? "")}`;
    case "copyPath":
      return `${String(step.from ?? "")} -> ${String(step.to ?? "")}`;
    case "deletePath":
      return `path: ${String(step.path ?? "")}${step.recursive === true ? " (recursive)" : ""}`;
    case "createDir":
      return `path: ${String(step.path ?? "")}`;
    case "readFile":
      return `${String(step.format ?? "text")}: ${String(step.path ?? "")} -> ${String(step.storeAs ?? "")}`;
    case "transform":
      return `${summarizeExpression(step.expression)} -> ${String(step.storeAs ?? "")}`;
    default:
      return step.action;
  }
}

function formatIfElseSummary(step: ActionStep): string {
  if (step.condition === undefined) {
    return `${String(step.operator ?? "eq")}: ${String(step.left ?? "")}`;
  }

  return formatConditionTreeSummary(step.condition);
}

const WHOLE_CONTEXT_PLACEHOLDER = /^\{\{\s*context\.([^}\s]+)\s*\}\}$/;
const DEFAULT_MAX_ITERATIONS = 1000;

/** "{{context.status}}" → "status"; anything else is shown as written. */
function shortenOperand(value: unknown): string {
  const text = String(value ?? "").trim();
  return WHOLE_CONTEXT_PLACEHOLDER.exec(text)?.[1] ?? text;
}

function formatWhileSummary(step: ActionStep): string {
  const right = step.right === undefined || step.right === "" ? "" : ` ${shortenOperand(step.right)}`;
  const condition =
    step.condition === undefined
      ? `${shortenOperand(step.left)} ${String(step.operator ?? "eq")}${right}`
      : formatConditionTreeSummary(step.condition);
  return `while ${condition} (max ${String(step.maxIterations ?? DEFAULT_MAX_ITERATIONS)})`;
}

function formatConditionTreeSummary(rawCondition: unknown): string {
  const condition = isRecord(rawCondition) ? rawCondition : {};
  const groupKey = ["and", "or"].find((key) => Array.isArray(condition[key]));
  if (groupKey) {
    return `${groupKey} (${(condition[groupKey] as unknown[]).length} rules)`;
  }

  return condition.not !== undefined ? "not (combined)" : "combined condition";
}

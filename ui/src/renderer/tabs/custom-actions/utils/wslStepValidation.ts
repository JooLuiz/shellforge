import { isWindowsPlatform } from "../../../../shared/platform";
import type { ActionStep, StepPath } from "../../../../shared/types";
import { getRendererPlatform } from "../../../hooks/appPlatform";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";
import { WSL_PATH_FIELDS, classifyEditorPath, describeLocation, findWslOptionIssue, stepUsesWsl } from "./wslPathRules";

// Mirrors commands/action-runner/wslStepOptionsValidator.js and the copyPath location rule in
// commands/action-runner/pathStepValidators.js. Paths with templates are checked when the step runs.

// apiRequest has its own "timeout" (see integrationFields.ts).
const WSL_TIMEOUT_STEPS = new Set(["listPaths", "copyPath", "deletePath", "createDir", "readFile", "writeFile"]);

function isTemplateText(value: unknown): boolean {
  return typeof value === "string" && value.includes("{{");
}

function literalPaths(step: ActionStep): Array<[string, string]> {
  return (WSL_PATH_FIELDS[step.action] ?? [])
    .map((fieldKey): [string, unknown] => [fieldKey, step[fieldKey]])
    .filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].length > 0 && !isTemplateText(entry[1]));
}

function hasWslOption(step: ActionStep): boolean {
  return step.wsl !== undefined || (step.wslDistro !== undefined && step.wslDistro !== "");
}

/** An opted-in step must use WSL paths ("/mnt/c/..." counts, it runs as "C:\..."), in the named distro. */
function findOptInPathIssue(step: ActionStep): string | null {
  const distro = typeof step.wslDistro === "string" && step.wslDistro !== "" ? step.wslDistro : null;
  const optionLabel = distro ? "WSL distro" : "Run in WSL";

  for (const [, rawPath] of literalPaths(step)) {
    const target = classifyEditorPath(rawPath, true);
    const isMntPath = target.kind === "windows" && rawPath.startsWith("/");
    if (target.kind !== "wsl" && !isMntPath) {
      return `${optionLabel} only applies to WSL paths (e.g. /home/...), not "${rawPath}".`;
    }
    if (distro && target.kind === "wsl" && target.distro !== null && target.distro.toLowerCase() !== distro.toLowerCase()) {
      return `WSL distro "${distro}" doesn't match the distro in "${rawPath}".`;
    }
  }
  return null;
}

function findWslOptionsIssue(step: ActionStep): string | null {
  if (!hasWslOption(step)) {
    return null;
  }
  if (!WSL_PATH_FIELDS[step.action]) {
    return "Run in WSL and WSL distro are only used by steps with file paths.";
  }
  if (step.action === "apiRequest" && stepUsesWsl(step) && step.saveTo === undefined && step.saveToDir === undefined) {
    return "Run in WSL and WSL distro require Save response to file or Save to folder.";
  }

  const optionIssue = findWslOptionIssue(step);
  if (optionIssue || !stepUsesWsl(step) || isTemplateText(step.wslDistro)) {
    return optionIssue;
  }
  return findOptInPathIssue(step);
}

function findTimeoutIssue(step: ActionStep): string | null {
  if (!WSL_TIMEOUT_STEPS.has(step.action) || step.timeout === undefined) {
    return null;
  }
  if (typeof step.timeout !== "number" || !Number.isInteger(step.timeout) || step.timeout < 1) {
    return "Timeout must be a positive whole number of milliseconds.";
  }
  return null;
}

function findCopyLocationIssue(step: ActionStep): string | null {
  if (step.action !== "copyPath" || typeof step.from !== "string" || typeof step.to !== "string") {
    return null;
  }
  if (step.from.length === 0 || step.to.length === 0 || isTemplateText(step.from) || isTemplateText(step.to)) {
    return null;
  }

  const useWsl = stepUsesWsl(step);
  const fromTarget = classifyEditorPath(step.from, useWsl);
  const toTarget = classifyEditorPath(step.to, useWsl);
  const fromDistro = fromTarget.kind === "wsl" ? fromTarget.distro : null;
  const toDistro = toTarget.kind === "wsl" ? toTarget.distro : null;
  const distrosAgree = fromDistro === null || toDistro === null || fromDistro.toLowerCase() === toDistro.toLowerCase();

  if (fromTarget.kind === toTarget.kind && distrosAgree) {
    return null;
  }
  return `Copying between ${describeLocation(fromTarget)} and ${describeLocation(toTarget)} paths isn't supported.`;
}

// Off Windows the WSL fields are hidden and the runner ignores them (it still checks the option
// types when the action is saved), so the editor has nothing to check.
export function validateWslStepFields(
  step: ActionStep,
  stepPath: StepPath,
  platform: string = getRendererPlatform(),
): ActionEditorValidationIssue[] {
  if (!isWindowsPlatform(platform)) {
    return [];
  }

  const issues: ActionEditorValidationIssue[] = [];
  const optionsIssue = findWslOptionsIssue(step);
  if (optionsIssue) {
    const fieldKey = step.wslDistro !== undefined && step.wslDistro !== "" ? "wslDistro" : "wsl";
    issues.push({ stepPath, fieldKey, message: optionsIssue });
  }

  const timeoutIssue = findTimeoutIssue(step);
  if (timeoutIssue) {
    issues.push({ stepPath, fieldKey: "timeout", message: timeoutIssue });
  }

  const copyIssue = findCopyLocationIssue(step);
  if (copyIssue) {
    issues.push({ stepPath, fieldKey: "to", message: copyIssue });
  }
  return issues;
}

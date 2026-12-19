import type { ActionStep, ProtectedDeletePaths, StepPath } from "../../../../shared/types";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";
import { findProtectedDeletePathIssue } from "./protectedDeletePath";

// Mirrors commands/action-runner/pathStepValidators.js and listPathsValidator.js. The deletePath
// home-folder and system-folder list comes from the main process (useProtectedDeletePaths).
const PATH_SEPARATOR = /[\\/]/;
const WILDCARD_CHARACTERS = /[*?]/;
const DOT_NAMES = new Set([".", ".."]);
const WINDOWS_ABSOLUTE_PATH = /^([a-zA-Z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+)/;
const WINDOWS_ROOT_PATH = /^([a-zA-Z]:[\\/]*|\\\\[^\\/]+[\\/][^\\/]+[\\/]*)$/;
const MAX_LIST_DEPTH = 100;

type IssueAdder = (fieldKey: string, message: string) => void;
type PathStepValidator = (
  step: ActionStep,
  addIssue: IssueAdder,
  protectedPaths: ProtectedDeletePaths | null | undefined,
) => void;

function isTemplateText(value: unknown): boolean {
  return typeof value === "string" && value.includes("{{");
}

function isBlank(value: unknown): boolean {
  return typeof value !== "string" || value.trim().length === 0;
}

function requireFields(step: ActionStep, fields: Array<[string, string]>, addIssue: IssueAdder): void {
  fields.forEach(([fieldKey, label]) => {
    if (isBlank(step[fieldKey])) {
      addIssue(fieldKey, `${label} is required.`);
    }
  });
}

function isNameWithSeparator(value: unknown): boolean {
  return typeof value === "string" && !isTemplateText(value) && PATH_SEPARATOR.test(value);
}

function validateWriteFile(step: ActionStep, addIssue: IssueAdder): void {
  if (step.append === true && step.backupIfExists === true) {
    addIssue("append", "Append to file can't be combined with Backup if exists.");
  }
}

function validateListPaths(step: ActionStep, addIssue: IssueAdder): void {
  requireFields(step, [["path", "Folder"], ["storeAs", "Store as"]], addIssue);

  if (isNameWithSeparator(step.pattern)) {
    addIssue("pattern", 'Name pattern matches names only: remove "/" and "\\".');
  }

  if (step.maxDepth !== undefined) {
    const maxDepth = step.maxDepth;
    if (typeof maxDepth !== "number" || !Number.isInteger(maxDepth) || maxDepth < 1 || maxDepth > MAX_LIST_DEPTH) {
      addIssue("maxDepth", `Max depth must be a whole number from 1 to ${MAX_LIST_DEPTH}.`);
    } else if (step.recursive !== true) {
      addIssue("maxDepth", "Max depth requires Include subfolders.");
    }
  }

  const contains = step.contains;
  if (typeof contains === "string" && contains.length > 0 && !isTemplateText(contains)) {
    if (PATH_SEPARATOR.test(contains) || WILDCARD_CHARACTERS.test(contains) || DOT_NAMES.has(contains)) {
      addIssue("contains", 'Folder contains must be one exact name, without "/", "\\", "*" or "?", and not "." or "..".');
    } else if (step.type === "file") {
      addIssue("contains", 'Folder contains only matches folders: set Type to "dir" or "any".');
    }
  }
}

function validateCopyPath(step: ActionStep, addIssue: IssueAdder): void {
  requireFields(step, [["from", "From"], ["to", "To"]], addIssue);

  if (Array.isArray(step.exclude) && step.exclude.some(isNameWithSeparator)) {
    addIssue("exclude", 'Exclude names match names only: remove "/" and "\\".');
  }

  const hasSurroundingSpaces = (pattern: unknown): boolean =>
    typeof pattern === "string" && pattern.length > 0 && pattern !== pattern.trim();
  if (Array.isArray(step.exclude) && step.exclude.some(hasSurroundingSpaces)) {
    addIssue("exclude", "Exclude names can't start or end with spaces.");
  }

  if (step.overwrite === false && step.retry !== undefined) {
    addIssue("overwrite", "Overwrite false can't be used with Retry on failure (a partial copy would make every retry fail).");
  }
}

function validateDeletePath(
  step: ActionStep,
  addIssue: IssueAdder,
  protectedPaths: ProtectedDeletePaths | null | undefined,
): void {
  requireFields(step, [["path", "Path"]], addIssue);

  const targetPath = step.path;
  if (isBlank(targetPath) || isTemplateText(targetPath)) {
    return;
  }

  const trimmedPath = String(targetPath).trim();
  if (!WINDOWS_ABSOLUTE_PATH.test(trimmedPath)) {
    addIssue("path", "Path must be absolute (e.g. C:\\folder\\file.txt).");
  } else if (WINDOWS_ROOT_PATH.test(trimmedPath)) {
    addIssue("path", "Deleting a drive or share root is not allowed.");
  } else {
    const protectedIssue = findProtectedDeletePathIssue(trimmedPath, protectedPaths);
    if (protectedIssue) {
      addIssue("path", protectedIssue);
    }
  }
}

const VALIDATORS_BY_ACTION: Record<string, PathStepValidator> = {
  writeFile: validateWriteFile,
  listPaths: validateListPaths,
  copyPath: validateCopyPath,
  deletePath: validateDeletePath,
  createDir: (step, addIssue) => requireFields(step, [["path", "Path"]], addIssue),
};

export function validatePathStepFields(
  step: ActionStep,
  stepPath: StepPath,
  protectedPaths?: ProtectedDeletePaths | null,
): ActionEditorValidationIssue[] {
  const validate = VALIDATORS_BY_ACTION[step.action];
  if (!validate) {
    return [];
  }

  const issues: ActionEditorValidationIssue[] = [];
  validate(step, (fieldKey, message) => issues.push({ stepPath, fieldKey, message }), protectedPaths);
  return issues;
}

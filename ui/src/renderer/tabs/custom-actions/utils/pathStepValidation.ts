import { isWindowsPlatform } from "../../../../shared/platform";
import type { ActionStep, ProtectedDeletePaths, StepPath } from "../../../../shared/types";
import { getRendererPlatform } from "../../../hooks/appPlatform";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";
import {
  findProtectedDeletePathIssue,
  toAdminShareDriveForm,
  type ProtectedDeletePathOptions,
} from "./protectedDeletePath";
import {
  classifyEditorPath,
  findWslDeletePathIssue,
  normalizePosixPath,
  stepUsesWsl,
} from "./wslPathRules";

// Mirrors commands/action-runner/pathStepValidators.js and listPathsValidator.js. The deletePath
// home-folder and system-folder list comes from the main process (useProtectedDeletePaths).
const PATH_SEPARATOR = /[\\/]/;
const WILDCARD_CHARACTERS = /[*?]/;
const DOT_NAMES = new Set([".", ".."]);
// Same patterns as commands/action-runner/pathSafety.js isFullyQualifiedPath ("\tmp" is refused).
const WINDOWS_DRIVE_PATH = /^[A-Za-z]:[\\/]/;
const WINDOWS_UNC_PATH = /^[\\/]{2}[^\\/]+[\\/]+[^\\/]+/;
const WINDOWS_ROOT_PATH = /^([a-zA-Z]:[\\/]*|[\\/]{2}[^\\/]+[\\/]+[^\\/]+[\\/]*)$/;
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

function validateExclude(exclude: unknown, addIssue: IssueAdder): void {
  if (exclude === undefined) {
    return;
  }

  // One message at a time: entry type first, then spaces, then separators.
  const isNonEmptyText = (pattern: unknown): boolean => typeof pattern === "string" && pattern.length > 0;
  if (!Array.isArray(exclude) || !exclude.every(isNonEmptyText)) {
    addIssue("exclude", "Exclude names: every entry must be a non-empty name or pattern.");
  } else if (exclude.some((pattern: string) => pattern !== pattern.trim())) {
    addIssue("exclude", "Exclude names can't start or end with spaces.");
  } else if (exclude.some(isNameWithSeparator)) {
    addIssue("exclude", 'Exclude names match names only: remove "/" and "\\".');
  }
}

function validateCopyPath(step: ActionStep, addIssue: IssueAdder): void {
  requireFields(step, [["from", "From"], ["to", "To"]], addIssue);
  validateExclude(step.exclude, addIssue);

  if (step.overwrite === false && step.retry !== undefined) {
    addIssue("overwrite", "Overwrite false can't be used with Retry on failure (a partial copy would make every retry fail).");
  }
}

function reportProtectedDeletePath(
  rawPath: string,
  addIssue: IssueAdder,
  protectedPaths: ProtectedDeletePaths | null | undefined,
  options?: ProtectedDeletePathOptions,
): void {
  const protectedIssue = findProtectedDeletePathIssue(rawPath, protectedPaths, options);
  if (protectedIssue) {
    addIssue("path", protectedIssue);
  }
}

// Off Windows: an absolute POSIX path, not "/" itself, and not a protected folder.
function validatePosixDeletePath(
  rawPath: string,
  addIssue: IssueAdder,
  protectedPaths: ProtectedDeletePaths | null | undefined,
): void {
  if (!rawPath.startsWith("/")) {
    addIssue("path", "Path must be absolute (e.g. /home/me/folder).");
  } else if (normalizePosixPath(rawPath) === "/") {
    addIssue("path", "Deleting the root folder is not allowed.");
  } else {
    reportProtectedDeletePath(normalizePosixPath(rawPath), addIssue, protectedPaths, { caseSensitive: true });
  }
}

function validateDeletePath(
  step: ActionStep,
  addIssue: IssueAdder,
  protectedPaths: ProtectedDeletePaths | null | undefined,
  platform: string = getRendererPlatform(),
): void {
  requireFields(step, [["path", "Path"]], addIssue);

  const targetPath = step.path;
  if (isBlank(targetPath) || isTemplateText(targetPath)) {
    return;
  }

  if (!isWindowsPlatform(platform)) {
    validatePosixDeletePath(String(targetPath), addIssue, protectedPaths);
    return;
  }

  // Not trimmed: the runner checks the path as written, so " C:\x" is not a full path there.
  // A WSL path gets the WSL rules; with Run in WSL, "/mnt/c/x" is checked as "C:\x".
  const target = classifyEditorPath(String(targetPath), stepUsesWsl(step));
  if (target.kind === "wsl") {
    const wslIssue = findWslDeletePathIssue(target.posixPath);
    if (wslIssue) {
      addIssue("path", wslIssue);
    }
    return;
  }

  const rawPath = target.path;
  if (!WINDOWS_DRIVE_PATH.test(rawPath) && !WINDOWS_UNC_PATH.test(rawPath)) {
    addIssue("path", "Path must be absolute (e.g. C:\\folder\\file.txt, or /home/me/folder with Run in WSL).");
  } else if (WINDOWS_ROOT_PATH.test(rawPath) || WINDOWS_ROOT_PATH.test(toAdminShareDriveForm(rawPath))) {
    addIssue("path", "Deleting a drive or share root is not allowed.");
  } else {
    reportProtectedDeletePath(rawPath, addIssue, protectedPaths);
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

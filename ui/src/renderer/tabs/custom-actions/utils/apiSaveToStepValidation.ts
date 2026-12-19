import type { ActionStep, StepPath } from "../../../../shared/types";
import type { ActionEditorValidationIssue } from "./actionEditorValidation";
import { readStepMethod } from "./apiFormStepValidation";

// Mirrors the save checks in commands/action-runner/apiRequestValidator.js and the file name
// check in commands/action-runner/handlers/apiSaveTo.js (findFileNameIssue), in the same order.

const SAVE_KEYS = ["saveTo", "saveToDir", "fileName"] as const;
type SaveKey = (typeof SAVE_KEYS)[number];

const SAVE_LABELS: Record<SaveKey, string> = {
  saveTo: "Save response to file",
  saveToDir: "Save to folder",
  fileName: "File name",
};

// eslint-disable-next-line no-control-regex
const UNSAFE_NAME_CHARACTERS = /[/\\:*?"<>|\u0000-\u001f]/;
// Device names, also with an extension or spaces before it; Windows reads ¹ ² ³ as digits.
const RESERVED_WINDOWS_NAME = /^(con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³]) *(\..*)?$/i;

interface SaveIssue {
  fieldKey: SaveKey;
  message: string;
}

const issueFor = (fieldKey: SaveKey, message: string): SaveIssue => ({ fieldKey, message });

/** Returns why `fileName` can't be used as a bare file name, or null when it is safe. */
export function findFileNameIssue(fileName: string): string | null {
  if (fileName === "." || fileName === "..") {
    return `File name "${fileName}" is not a file name.`;
  }

  if (UNSAFE_NAME_CHARACTERS.test(fileName)) {
    return 'File name must be a name only, without folders or the characters \\ / : * ? " < > |.';
  }

  if (/[. ]$/.test(fileName)) {
    return "File name can't end with a dot or a space.";
  }

  if (RESERVED_WINDOWS_NAME.test(fileName)) {
    return `File name "${fileName}" is a reserved Windows device name.`;
  }

  return null;
}

function findFieldTypeIssue(step: ActionStep): SaveIssue | null {
  const invalidKey = SAVE_KEYS.find((key) => {
    const value = step[key];
    return value !== undefined && (typeof value !== "string" || value.trim().length === 0);
  });

  return invalidKey ? issueFor(invalidKey, `${SAVE_LABELS[invalidKey]} must not be empty.`) : null;
}

function findCombinationIssue(step: ActionStep): SaveIssue | null {
  if (step.saveTo !== undefined && step.saveToDir !== undefined) {
    return issueFor("saveToDir", "Use either Save response to file (a full path) or Save to folder with File name, not both.");
  }

  if (step.saveTo !== undefined && step.fileName !== undefined) {
    return issueFor("fileName", "File name only applies to Save to folder (Save response to file is already the full path).");
  }

  if (step.saveToDir !== undefined && step.fileName === undefined) {
    return issueFor("fileName", "Save to folder needs a File name.");
  }

  if (step.fileName !== undefined && step.saveToDir === undefined) {
    return issueFor("saveToDir", "File name needs Save to folder.");
  }

  return null;
}

function findConflictIssue(step: ActionStep, saveKey: SaveKey): SaveIssue | null {
  if (step.paginate !== undefined) {
    return issueFor(saveKey, "Saving to a file can't be used with Paginate.");
  }

  // Mask stored value is allowed: it masks the error body stored when nothing is saved.
  if (readStepMethod(step) === "HEAD") {
    return issueFor(saveKey, "Saving to a file can't be used with method HEAD (it returns no body).");
  }

  return null;
}

function findSaveIssue(step: ActionStep): SaveIssue | null {
  if (!SAVE_KEYS.some((key) => step[key] !== undefined)) {
    return null;
  }

  const saveKey: SaveKey = step.saveTo !== undefined ? "saveTo" : "saveToDir";
  const issue = findFieldTypeIssue(step) ?? findCombinationIssue(step) ?? findConflictIssue(step, saveKey);
  if (issue) {
    return issue;
  }

  // A name with a template is checked when the step runs, after interpolation.
  const fileName = step.fileName;
  if (typeof fileName === "string" && !fileName.includes("{{")) {
    const nameIssue = findFileNameIssue(fileName);
    return nameIssue ? issueFor("fileName", nameIssue) : null;
  }

  return null;
}

export function validateApiSaveToStepFields(step: ActionStep, stepPath: StepPath): ActionEditorValidationIssue[] {
  const issue = findSaveIssue(step);
  return issue ? [{ stepPath, ...issue }] : [];
}

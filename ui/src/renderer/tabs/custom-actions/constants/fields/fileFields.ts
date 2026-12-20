import type { StepFieldDefinition } from "../../types";
import { wslFields } from "./wslFields";

export const fileStepFields: Record<string, StepFieldDefinition[]> = {
  writeFile: [
    {
      key: "path",
      label: "Path",
      type: "string",
      supportsInterpolation: true,
      hint: "Absolute path of the file to write (Windows, or with Run in WSL a WSL path such as /home/me/STATUS.md)",
      example: "C:\\output\\report.txt",
    },
    {
      key: "content",
      label: "Content",
      type: "string",
      supportsInterpolation: true,
      hint: "Text content to write — supports context interpolation",
      example: "Hello {{context.name}}",
    },
    {
      key: "backupIfExists",
      label: "Backup if exists",
      type: "boolean",
      hint: "Rename the existing file with a timestamp suffix before overwriting",
    },
    {
      key: "append",
      label: "Append to file",
      type: "boolean",
      hint: "Add the content to the end of the file instead of replacing it (no newline is added). Can't be combined with Backup if exists",
    },
    {
      key: "storeAs",
      label: "Store as",
      type: "string",
      hint: "Variable name to store the written file path",
      example: "reportPath",
    },
    ...wslFields(),
  ],
  readFile: [
    {
      key: "path",
      label: "Path",
      type: "string",
      supportsInterpolation: true,
      hint: "Absolute path of the file to read (Windows, or with Run in WSL a WSL path such as /home/me/ticket.json)",
      example: "C:\\output\\report.json",
    },
    {
      key: "format",
      label: "Format",
      type: "select",
      options: ["text", "json", "lines"],
      hint: "How to store the content — raw text, a parsed JSON value, or a list of non-empty lines",
      example: "json",
    },
    {
      key: "encoding",
      label: "Encoding",
      type: "select",
      options: ["utf8", "utf16le", "latin1", "ascii"],
      emptyOptionLabel: "(default: utf8)",
      hint: "Text encoding of the file",
      example: "utf8",
    },
    {
      key: "storeAs",
      label: "Store as",
      type: "string",
      hint: "Variable name to store the file content",
      example: "report",
    },
    {
      key: "optional",
      label: "Optional",
      type: "boolean",
      hint: "If the file does not exist, store null instead of failing",
    },
    {
      key: "secret",
      label: "Mask stored value",
      type: "boolean",
      hint: "Hide this file's content in later logs",
    },
    ...wslFields(),
  ],
};

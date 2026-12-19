import { describe, expect, it } from "vitest";
import type { ActionStep, StepPath } from "../../../../shared/types";
import { findFileNameIssue, validateApiSaveToStepFields } from "./apiSaveToStepValidation";

const PATH: StepPath = [{ arrayKey: "steps", stepIndex: 0 }];

function saveIssue(extra: Partial<ActionStep>) {
  const step = { action: "apiRequest", url: "https://x.test", ...extra } as ActionStep;
  return validateApiSaveToStepFields(step, PATH)[0] ?? null;
}

describe("apiRequest save-to-file validation", () => {
  it("accepts valid save configs", () => {
    expect(saveIssue({})).toBeNull();
    expect(saveIssue({ saveTo: "C:\\Downloads\\report.pdf" })).toBeNull();
    expect(saveIssue({ saveToDir: "{{context.dir}}", fileName: "{{context.att.filename}}" })).toBeNull();
    expect(saveIssue({ saveTo: "out.bin", secret: false, secretPaths: [] })).toBeNull();
  });

  it("rejects empty values on the field that is empty", () => {
    expect(saveIssue({ saveTo: "  " })).toMatchObject({ fieldKey: "saveTo", message: expect.stringMatching(/must not be empty/) });
    expect(saveIssue({ saveToDir: "C:\\d", fileName: "" })).toMatchObject({ fieldKey: "fileName" });
  });

  it("rejects wrong combinations", () => {
    expect(saveIssue({ saveTo: "a", saveToDir: "b", fileName: "c" })?.message).toMatch(/not both/);
    expect(saveIssue({ saveTo: "a", fileName: "c" })).toMatchObject({ fieldKey: "fileName", message: expect.stringMatching(/only applies to Save to folder/) });
    expect(saveIssue({ saveToDir: "b" })).toMatchObject({ fieldKey: "fileName", message: "Save to folder needs a File name." });
    expect(saveIssue({ fileName: "c" })).toMatchObject({ fieldKey: "saveToDir", message: "File name needs Save to folder." });
  });

  it("rejects paginate, masking and HEAD", () => {
    expect(saveIssue({ saveTo: "a", paginate: { type: "link" } })).toMatchObject({ fieldKey: "saveTo", message: expect.stringMatching(/Paginate/) });
    expect(saveIssue({ saveToDir: "b", fileName: "c", secret: true, secretPaths: ["token"] })).toBeNull();
    expect(saveIssue({ saveTo: "a", method: "head" })?.message).toMatch(/method HEAD/);
  });

  it("checks a plain file name but leaves templates for run time", () => {
    expect(saveIssue({ saveToDir: "b", fileName: "../x.txt" })).toMatchObject({ fieldKey: "fileName", message: expect.stringMatching(/without folders/) });
    expect(saveIssue({ saveToDir: "b", fileName: "{{context.name}}" })).toBeNull();
  });

  it("findFileNameIssue mirrors the runner's rules", () => {
    for (const name of ["../x", "a/b", "a\\b", "a:b", "CON", "nul.txt", "COM1.log", "CONIN$", "conout$.log", "COM¹.txt", "lpt³", "COM0", "NUL .txt", "x.", "x ", ".", "..", "a\u0001b", "q?.txt"]) {
      expect(findFileNameIssue(name), name).not.toBeNull();
    }
    for (const name of ["report.pdf", "Screenshot 2026-12-01 at 10.15.png", "naïve résumé.docx", ".env.example", "console.log.txt", "COM10.txt", "conin.txt"]) {
      expect(findFileNameIssue(name), name).toBeNull();
    }
  });
});

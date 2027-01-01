import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionStep, AppConfig, ProtectedDeletePaths } from "../../../../shared/types";
import { integrationStepFields } from "../constants/fields/integrationFields";
import { pathStepFields } from "../constants/fields/pathFields";
import type { ActionEditorDraft, StepFieldDefinition } from "../types";
import { validateActionEditorDraft } from "./actionEditorValidation";
import { classifyEditorPath, mayUseWslPath } from "./wslPathRules";
import { validateWslStepFields } from "./wslStepValidation";

// The editor on Linux: WSL fields hidden and unchecked, every path native, POSIX deletePath rules.

const STEP_PATH = [{ arrayKey: "steps", stepIndex: 0 }];
const baseConfig = { actionRunner: {} } as unknown as AppConfig;
const PROTECTED_PATHS: ProtectedDeletePaths = { homeFolders: ["/home/me", "/home"], systemFolders: [] };

function issues(step: ActionStep, protectedPaths: ProtectedDeletePaths | null = null): string[] {
  const draft = {
    actionName: "MyAction",
    actionConfig: { steps: [step] },
    customActionUi: { availableOnCLI: false, favorite: false, aliases: [] },
  } as ActionEditorDraft;
  return validateActionEditorDraft(draft, baseConfig, protectedPaths).map(
    (issue) => `${issue.fieldKey}: ${issue.message}`,
  );
}

function field(fields: Record<string, StepFieldDefinition[]>, action: string, key: string) {
  return fields[action].find((definition) => definition.key === key);
}

describe("editor rules on Linux", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { api: { platform: "linux" } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("hides the WSL toggle, distro and timeout fields", () => {
    const wslStep = { action: "createDir", path: "/srv", wsl: true, timeout: 5 };
    expect(field(pathStepFields, "createDir", "wsl")?.visibleWhen?.(wslStep)).toBe(false);
    expect(field(pathStepFields, "createDir", "wslDistro")?.visibleWhen?.(wslStep)).toBe(false);
    expect(field(pathStepFields, "createDir", "timeout")?.visibleWhen?.(wslStep)).toBe(false);
    const apiStep = { action: "apiRequest", url: "x", saveTo: "/srv/a", wsl: true };
    expect(field(integrationStepFields, "apiRequest", "wsl")?.visibleWhen?.(apiStep)).toBe(false);
  });

  it("treats every path as native and never as a WSL path", () => {
    expect(classifyEditorPath("\\\\wsl.localhost\\Ubuntu\\srv", true)).toEqual({
      kind: "windows",
      path: "\\\\wsl.localhost\\Ubuntu\\srv",
    });
    expect(mayUseWslPath({ action: "createDir", path: "/srv", wsl: true })).toBe(false);
  });

  it("skips the WSL checks", () => {
    expect(validateWslStepFields({ action: "deletePath", path: "/home/x", wsl: "yes" }, STEP_PATH)).toEqual([]);
    expect(issues({ action: "createDir", path: "/srv/x", wsl: true, timeout: 0 })).toEqual([]);
    expect(issues({ action: "copyPath", from: "/a", to: "\\\\wsl$\\Ubuntu\\b" })).toEqual([]);
  });

  it("accepts an absolute POSIX deletePath and refuses root, relative and protected paths", () => {
    expect(issues({ action: "deletePath", path: "/home/me/x" }, PROTECTED_PATHS)).toEqual([]);
    expect(issues({ action: "deletePath", path: "/" })).toEqual(["path: Deleting the root folder is not allowed."]);
    expect(issues({ action: "deletePath", path: "//" })).toEqual(["path: Deleting the root folder is not allowed."]);
    expect(issues({ action: "deletePath", path: "relative/x" })).toEqual([
      "path: Path must be absolute (e.g. /home/me/folder).",
    ]);
    expect(issues({ action: "deletePath", path: "/home/me/" }, PROTECTED_PATHS)[0]).toMatch(/home folder/);
  });

  it("normalizes the deletePath before the protected check and compares it case-sensitively", () => {
    const homeOnly: ProtectedDeletePaths = { homeFolders: ["/home/me"], systemFolders: [] };
    expect(issues({ action: "deletePath", path: "/home//me" }, homeOnly)[0]).toMatch(/home folder/);
    expect(issues({ action: "deletePath", path: "/home/me/x/.." }, homeOnly)[0]).toMatch(/home folder/);
    expect(issues({ action: "deletePath", path: "/home/Me" }, homeOnly)).toEqual([]);
  });
});

describe("editor rules on win32 stay the same", () => {
  it("still classifies WSL paths and checks WSL options", () => {
    expect(classifyEditorPath("/srv", true, "win32")).toEqual({ kind: "wsl", posixPath: "/srv", distro: null });
    expect(mayUseWslPath({ action: "createDir", path: "/srv", wsl: true }, "win32")).toBe(true);
    expect(validateWslStepFields({ action: "createDir", path: "/x", wsl: "yes" }, STEP_PATH, "win32")).toHaveLength(1);
  });
});

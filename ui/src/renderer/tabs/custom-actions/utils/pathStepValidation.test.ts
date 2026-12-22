import { describe, expect, it } from "vitest";
import type { ActionStep, AppConfig, ProtectedDeletePaths } from "../../../../shared/types";
import type { ActionEditorDraft } from "../types";
import { validateActionEditorDraft } from "./actionEditorValidation";
import { createEmptyStep } from "./stepUtils";
import { summarizeStep } from "./stepSummary";

const baseConfig = { actionRunner: {} } as unknown as AppConfig;

const PROTECTED_PATHS: ProtectedDeletePaths = {
  homeFolders: ["C:\\Users\\alice", "C:\\Users"],
  systemFolders: ["C:\\Windows", "C:\\Program Files"],
};

function validateStep(step: ActionStep, protectedPaths?: ProtectedDeletePaths) {
  const draft: ActionEditorDraft = {
    actionName: "MyAction",
    actionConfig: { steps: [step] },
    customActionUi: { availableOnCLI: false, favorite: false, aliases: [] },
  } as ActionEditorDraft;

  return validateActionEditorDraft(draft, baseConfig, protectedPaths);
}

function issueKeys(step: ActionStep, protectedPaths?: ProtectedDeletePaths): string[] {
  return validateStep(step, protectedPaths).map((issue) => issue.fieldKey);
}

describe("path step validation", () => {
  it("accepts complete steps, including templated paths", () => {
    expect(issueKeys({ action: "createDir", path: "{{context.root}}\\out" })).toEqual([]);
    expect(issueKeys({ action: "deletePath", path: "C:\\cache\\x", recursive: true })).toEqual([]);
    expect(issueKeys({ action: "deletePath", path: "{{context.entry.path}}" })).toEqual([]);
    expect(
      issueKeys({ action: "copyPath", from: "C:\\a", to: "C:\\b", exclude: ["node_modules", "*.log"], retry: { times: 2 } }),
    ).toEqual([]);
    expect(
      issueKeys({ action: "listPaths", path: "C:\\x", storeAs: "found", pattern: "*.md", recursive: true, maxDepth: 2 }),
    ).toEqual([]);
  });

  it("flags empty required fields of new steps", () => {
    expect(issueKeys(createEmptyStep("listPaths"))).toEqual(["path", "storeAs"]);
    expect(issueKeys(createEmptyStep("copyPath"))).toEqual(["from", "to"]);
    expect(issueKeys(createEmptyStep("deletePath"))).toEqual(["path"]);
    expect(issueKeys(createEmptyStep("createDir"))).toEqual(["path"]);
  });

  it("requires an absolute deletePath path and refuses roots", () => {
    expect(issueKeys({ action: "deletePath", path: "cache\\x" })).toEqual(["path"]);
    expect(issueKeys({ action: "deletePath", path: "C:\\" })).toEqual(["path"]);
    expect(issueKeys({ action: "deletePath", path: "\\\\server\\share" })).toEqual(["path"]);
    expect(issueKeys({ action: "deletePath", path: "\\\\server\\share\\folder" })).toEqual([]);
    expect(issueKeys({ action: "deletePath", path: "\\tmp" })).toEqual(["path"]);
  });

  it("checks the deletePath path as written, with the runner's patterns", () => {
    expect(issueKeys({ action: "deletePath", path: " C:/temp/x" })).toEqual(["path"]);
    expect(issueKeys({ action: "deletePath", path: "//server/share/x" })).toEqual([]);
    expect(issueKeys({ action: "deletePath", path: "//server/share/" })).toEqual(["path"]);
    expect(issueKeys({ action: "deletePath", path: "\\\\server\\\\share\\x" })).toEqual([]);
  });

  it("treats admin-share paths like their drive form", () => {
    const messageFor = (targetPath: string) =>
      validateStep({ action: "deletePath", path: targetPath }, PROTECTED_PATHS).map((issue) => issue.message);

    expect(messageFor("\\\\localhost\\C$\\Users\\alice")).toEqual([expect.stringMatching(/home folder/)]);
    expect(messageFor("//PC1/c$/windows")).toEqual([expect.stringMatching(/system folder/)]);
    expect(messageFor("\\\\?\\UNC\\host\\C$\\Program Files\\")).toEqual([expect.stringMatching(/system folder/)]);
    expect(messageFor("\\\\?\\C:\\Windows")).toEqual([expect.stringMatching(/system folder/)]);
    expect(messageFor("\\\\localhost\\C$\\Users\\alice\\.cache")).toEqual([]);
    expect(messageFor("\\\\localhost\\C$")).toEqual([expect.stringMatching(/drive or share root/)]);
    expect(messageFor("\\\\?\\UNC\\host\\d$\\")).toEqual([expect.stringMatching(/drive or share root/)]);
  });

  it("treats device UNC paths like their plain UNC form", () => {
    const messageFor = (targetPath: string) =>
      validateStep({ action: "deletePath", path: targetPath }, PROTECTED_PATHS).map((issue) => issue.message);

    for (const rootPath of [
      "\\\\?\\UNC\\host\\share",
      "\\\\?\\UNC\\host\\share\\",
      "\\\\.\\UNC\\host\\share",
      "//?/UNC/host/share/",
      "//./unc/host/share",
    ]) {
      expect(messageFor(rootPath)).toEqual([expect.stringMatching(/drive or share root/)]);
    }
    expect(messageFor("\\\\?\\UNC\\host\\share\\sub")).toEqual([]);
    expect(messageFor("\\\\.\\UNC\\host\\share\\sub")).toEqual([]);
    expect(messageFor("\\\\?\\UNC\\host\\C$\\Users\\alice")).toEqual([expect.stringMatching(/home folder/)]);
  });

  it("refuses the home folder, its parents and system folders once the list is loaded", () => {
    const messageFor = (targetPath: string) =>
      validateStep({ action: "deletePath", path: targetPath }, PROTECTED_PATHS).map((issue) => issue.message);

    expect(messageFor("c:/users/ALICE/")).toEqual([expect.stringMatching(/home folder/)]);
    expect(messageFor("C:\\Users")).toEqual([expect.stringMatching(/home folder/)]);
    expect(messageFor("C:\\Program Files")).toEqual([expect.stringMatching(/system folder/)]);
    expect(messageFor("C:\\Users\\alice\\.cache")).toEqual([]);
    expect(messageFor("C:\\Windows\\Temp\\x")).toEqual([]);
    // Not loaded yet (or unavailable): the runner still refuses these.
    expect(issueKeys({ action: "deletePath", path: "C:\\Users" })).toEqual([]);
  });

  it("checks listPaths options", () => {
    const base: ActionStep = { action: "listPaths", path: "C:\\x", storeAs: "found" };
    expect(issueKeys({ ...base, pattern: "sub/*.md" })).toEqual(["pattern"]);
    expect(issueKeys({ ...base, maxDepth: 2 })).toEqual(["maxDepth"]);
    expect(issueKeys({ ...base, recursive: true, maxDepth: 0 })).toEqual(["maxDepth"]);
    expect(issueKeys({ ...base, contains: "*.git" })).toEqual(["contains"]);
    expect(issueKeys({ ...base, contains: ".gi?" })).toEqual(["contains"]);
    expect(issueKeys({ ...base, contains: "{{context.marker}}" })).toEqual([]);
    expect(issueKeys({ ...base, contains: "." })).toEqual(["contains"]);
    expect(issueKeys({ ...base, contains: ".." })).toEqual(["contains"]);
    expect(issueKeys({ ...base, contains: ".git", type: "file" })).toEqual(["contains"]);
  });

  it("checks copyPath exclude and overwrite with retry", () => {
    const base: ActionStep = { action: "copyPath", from: "C:\\a", to: "C:\\b" };
    expect(issueKeys({ ...base, exclude: ["a\\b"] })).toEqual(["exclude"]);
    expect(issueKeys({ ...base, exclude: [" node_modules"] })).toEqual(["exclude"]);
    expect(issueKeys({ ...base, exclude: ["*.log "] })).toEqual(["exclude"]);
    expect(issueKeys({ ...base, exclude: ["node_modules", ""] })).toEqual(["exclude"]);
    expect(issueKeys({ ...base, exclude: [3] })).toEqual(["exclude"]);
    expect(issueKeys({ ...base, exclude: "node_modules" })).toEqual(["exclude"]);
    expect(issueKeys({ ...base, overwrite: false, retry: { times: 2 } })).toEqual(["overwrite"]);
  });

  it("rejects writeFile append with backupIfExists", () => {
    expect(issueKeys({ action: "writeFile", path: "C:\\x.md", content: "a", append: true })).toEqual([]);
    expect(issueKeys({ action: "writeFile", path: "C:\\x.md", content: "a", append: true, backupIfExists: true })).toEqual([
      "append",
    ]);
  });
});

describe("path step defaults and summaries", () => {
  it("creates empty path steps", () => {
    expect(createEmptyStep("listPaths")).toEqual({ action: "listPaths", path: "", pattern: "*", storeAs: "" });
    expect(createEmptyStep("copyPath")).toEqual({ action: "copyPath", from: "", to: "" });
    expect(createEmptyStep("deletePath")).toEqual({ action: "deletePath", path: "" });
    expect(createEmptyStep("createDir")).toEqual({ action: "createDir", path: "" });
  });

  it("summarizes path steps", () => {
    expect(summarizeStep({ action: "listPaths", path: "C:\\att", pattern: "*.md", storeAs: "plans" })).toBe(
      "*.md in C:\\att -> plans",
    );
    expect(summarizeStep({ action: "listPaths", path: "C:\\att", storeAs: "all" })).toBe("* in C:\\att -> all");
    expect(summarizeStep({ action: "copyPath", from: "C:\\a", to: "C:\\b" })).toBe("C:\\a -> C:\\b");
    expect(summarizeStep({ action: "deletePath", path: "C:\\c", recursive: true })).toBe("path: C:\\c (recursive)");
    expect(summarizeStep({ action: "createDir", path: "C:\\d" })).toBe("path: C:\\d");
    expect(summarizeStep({ action: "writeFile", path: "C:\\s.md", append: true })).toBe("append: C:\\s.md");
  });
});

import { describe, expect, it } from "vitest";
import type { ActionStep, AppConfig } from "../../../../shared/types";
import type { ActionEditorDraft } from "../types";
import { validateActionEditorDraft } from "./actionEditorValidation";
import {
  classifyEditorPath,
  describeLocation,
  findWslDeletePathIssue,
  findWslDistroIssue,
  findWslOptionIssue,
  mayUseWslPath,
  normalizePosixPath,
  stepUsesWsl,
} from "./wslPathRules";
import { integrationStepFields } from "../constants/fields/integrationFields";
import { pathStepFields } from "../constants/fields/pathFields";

const baseConfig = { actionRunner: {} } as unknown as AppConfig;

function issues(step: ActionStep) {
  const draft = {
    actionName: "MyAction",
    actionConfig: { steps: [step] },
    customActionUi: { availableOnCLI: false, favorite: false, aliases: [] },
  } as ActionEditorDraft;
  return validateActionEditorDraft(draft, baseConfig, null).map((issue) => `${issue.fieldKey}: ${issue.message}`);
}

function field(fields: typeof pathStepFields, action: string, key: string) {
  return fields[action].find((definition) => definition.key === key);
}

describe("wslPathRules", () => {
  it("classifies /... paths as WSL only when the step opts in, like the runner", () => {
    expect(classifyEditorPath("/home/me/../you/", true)).toEqual({ kind: "wsl", posixPath: "/home/you", distro: null });
    expect(classifyEditorPath("/home/me")).toEqual({ kind: "windows", path: "/home/me" });
    expect(classifyEditorPath("\\\\wsl.localhost\\Ubuntu\\srv")).toEqual({ kind: "wsl", posixPath: "/srv", distro: "Ubuntu" });
    expect(classifyEditorPath("//wsl$/Debian")).toEqual({ kind: "wsl", posixPath: "/", distro: "Debian" });
    expect(classifyEditorPath("/mnt/c/Users/me", true)).toEqual({ kind: "windows", path: "C:\\Users\\me" });
    expect(classifyEditorPath("/mnt/d", true)).toEqual({ kind: "windows", path: "D:\\" });
    expect(classifyEditorPath("/mnt/c/x")).toEqual({ kind: "windows", path: "/mnt/c/x" });
    expect(classifyEditorPath("C:\\x", true)).toEqual({ kind: "windows", path: "C:\\x" });
    expect(classifyEditorPath("\\\\server\\share")).toEqual({ kind: "windows", path: "\\\\server\\share" });
    expect(normalizePosixPath("a\\b\\.\\c")).toBe("/a/b/c");
  });

  it("opts in with wsl: true or a wslDistro", () => {
    expect(stepUsesWsl({ action: "createDir", wsl: true })).toBe(true);
    expect(stepUsesWsl({ action: "createDir", wslDistro: "Ubuntu" })).toBe(true);
    expect(stepUsesWsl({ action: "createDir", wsl: false, wslDistro: "" })).toBe(false);
    expect(findWslOptionIssue({ action: "createDir", wsl: "yes" })).toMatch(/on or off/);
    expect(findWslOptionIssue({ action: "createDir", wsl: false, wslDistro: "Ubuntu" })).toMatch(/turned off/);
    expect(findWslOptionIssue({ action: "createDir", wsl: true, wslDistro: "Ubuntu" })).toBeNull();
  });

  it("describes locations", () => {
    expect(describeLocation({ kind: "windows", path: "C:\\" })).toBe("Windows");
    expect(describeLocation({ kind: "wsl", posixPath: "/", distro: "Ubuntu" })).toBe("WSL (Ubuntu)");
    expect(describeLocation({ kind: "wsl", posixPath: "/", distro: null })).toBe("WSL (default distro)");
  });

  it("refuses WSL roots, top-level folders, homes, mounts and Windows drives", () => {
    expect(findWslDeletePathIssue("/")).toMatch(/root folder/);
    expect(findWslDeletePathIssue("/usr")).toMatch(/top-level/);
    expect(findWslDeletePathIssue("/home/me")).toMatch(/home folder/);
    expect(findWslDeletePathIssue("/mnt/wsl")).toMatch(/mount folder/);
    expect(findWslDeletePathIssue("/mnt/c/Users/me/tmp")).toMatch(/Windows drive path through WSL/);
    expect(findWslDeletePathIssue("/mnt/wsl/x")).toBeNull();
    expect(findWslDeletePathIssue("/home/me/.cache/x")).toBeNull();
  });

  it("checks distro names", () => {
    expect(findWslDistroIssue(undefined)).toBeNull();
    expect(findWslDistroIssue("Ubuntu-22.04")).toBeNull();
    expect(findWslDistroIssue("{{context.distro}}")).toBeNull();
    expect(findWslDistroIssue("a b")).toMatch(/distro name/);
    expect(findWslDistroIssue(3)).toMatch(/distro name/);
  });

  it("shows the distro and timeout fields once the step uses WSL", () => {
    expect(mayUseWslPath({ action: "createDir", path: "C:\\x" })).toBe(false);
    expect(mayUseWslPath({ action: "createDir", path: "/srv" })).toBe(false);
    expect(mayUseWslPath({ action: "createDir", path: "/srv", wsl: true })).toBe(true);
    expect(mayUseWslPath({ action: "copyPath", from: "\\\\wsl$\\Ubuntu\\a", to: "{{context.to}}" })).toBe(true);
    expect(mayUseWslPath({ action: "createDir", path: "C:\\x", wslDistro: "Ubuntu" })).toBe(true);
    expect(mayUseWslPath({ action: "shell", command: "\\\\wsl$\\Ubuntu\\srv" })).toBe(false);

    expect(field(pathStepFields, "createDir", "wsl")?.visibleWhen?.({ action: "createDir", path: "/srv" })).toBe(true);
    expect(field(pathStepFields, "createDir", "wslDistro")?.visibleWhen?.({ action: "createDir", path: "/srv" })).toBe(false);
    expect(field(pathStepFields, "createDir", "wslDistro")?.visibleWhen?.({ action: "createDir", path: "/srv", wsl: true })).toBe(true);
    expect(field(pathStepFields, "createDir", "timeout")?.visibleWhen?.({ action: "createDir", path: "/srv", wsl: true })).toBe(true);
    expect(field(pathStepFields, "createDir", "timeout")?.visibleWhen?.({ action: "createDir", path: "C:\\x", timeout: 5 })).toBe(true);

    expect(field(integrationStepFields, "apiRequest", "wsl")?.visibleWhen?.({ action: "apiRequest", url: "x" })).toBe(false);
    expect(field(integrationStepFields, "apiRequest", "wsl")?.visibleWhen?.({ action: "apiRequest", url: "x", saveTo: "/srv/a" })).toBe(true);
    const apiDistro = field(integrationStepFields, "apiRequest", "wslDistro");
    expect(apiDistro?.visibleWhen?.({ action: "apiRequest", url: "x", saveTo: "/srv/a", wsl: true })).toBe(true);
    // apiRequest keeps its own single "timeout" field.
    expect(integrationStepFields.apiRequest.filter((definition) => definition.key === "timeout")).toHaveLength(1);
  });
});

describe("WSL step validation", () => {
  it("accepts opted-in WSL paths, UNC paths and wslDistro on file steps", () => {
    expect(issues({ action: "createDir", path: "/srv/x", wslDistro: "Ubuntu" })).toEqual([]);
    expect(issues({ action: "createDir", path: "/srv/x", wsl: true, timeout: 60000 })).toEqual([]);
    expect(issues({ action: "createDir", path: "/mnt/c/x", wsl: true })).toEqual([]);
    expect(issues({ action: "deletePath", path: "/home/me/.cache/npm", recursive: true, wsl: true })).toEqual([]);
    expect(issues({ action: "copyPath", from: "\\\\wsl$\\Ubuntu\\a", to: "/b/c", wsl: true })).toEqual([]);
    expect(issues({ action: "readFile", path: "{{context.f}}", storeAs: "x", wslDistro: "Ubuntu" })).toEqual([]);
    expect(issues({ action: "apiRequest", url: "https://x.test", saveTo: "/srv/a", wslDistro: "{{context.d}}" })).toEqual([]);
  });

  it("reports wsl, wslDistro and timeout mistakes", () => {
    expect(issues({ action: "createDir", path: "C:\\x", wslDistro: "Ubuntu" })).toEqual([
      'wslDistro: WSL distro only applies to WSL paths (e.g. /home/...), not "C:\\x".',
    ]);
    expect(issues({ action: "createDir", path: "rel\\x", wsl: true })).toEqual([
      'wsl: Run in WSL only applies to WSL paths (e.g. /home/...), not "rel\\x".',
    ]);
    expect(issues({ action: "createDir", path: "/x/y", wsl: false, wslDistro: "Ubuntu" })[0]).toMatch(/turned off/);
    expect(issues({ action: "createDir", path: "\\\\wsl$\\Debian\\x", wslDistro: "Ubuntu" })[0]).toMatch(/doesn't match the distro/);
    expect(issues({ action: "createDir", path: "/x/y", wslDistro: "a b" })[0]).toMatch(/distro name/);
    expect(issues({ action: "apiRequest", url: "https://x.test", wsl: true })[0]).toMatch(/require Save response to file/);
    expect(issues({ action: "log", message: "x", wslDistro: "Ubuntu" })[0]).toMatch(/only used by steps with file paths/);
    expect(issues({ action: "createDir", path: "/x/y", wsl: true, timeout: 0 })).toEqual([
      "timeout: Timeout must be a positive whole number of milliseconds.",
    ]);
  });

  it("refuses copies between Windows and WSL or between distros", () => {
    expect(issues({ action: "copyPath", from: "C:\\a", to: "\\\\wsl$\\Ubuntu\\b" })).toEqual([
      "to: Copying between Windows and WSL (Ubuntu) paths isn't supported.",
    ]);
    expect(issues({ action: "copyPath", from: "C:\\a", to: "/b/c", wsl: true })).toContain(
      "to: Copying between Windows and WSL (default distro) paths isn't supported.",
    );
    expect(issues({ action: "copyPath", from: "\\\\wsl$\\Ubuntu\\a", to: "\\\\wsl$\\Debian\\b" })[0]).toMatch(/WSL \(Ubuntu\) and WSL \(Debian\)/);
    expect(issues({ action: "copyPath", from: "/mnt/c/a", to: "D:\\b" })).toEqual([]);
    expect(issues({ action: "copyPath", from: "{{context.a}}", to: "/b/c", wsl: true })).toEqual([]);
  });

  it("applies the WSL delete rules and checks /mnt paths as Windows paths", () => {
    expect(issues({ action: "deletePath", path: "/home/me", wsl: true })).toEqual(["path: Deleting a home folder is not allowed."]);
    expect(issues({ action: "deletePath", path: "\\\\wsl.localhost\\Ubuntu\\usr" })).toEqual([
      "path: Deleting a top-level WSL folder is not allowed.",
    ]);
    expect(issues({ action: "deletePath", path: "\\\\wsl.localhost\\Ubuntu\\mnt\\c\\Users\\me\\tmp" })[0]).toMatch(/Windows drive path through WSL/);
    expect(issues({ action: "deletePath", path: "/mnt/c", wsl: true })).toEqual(["path: Deleting a drive or share root is not allowed."]);
    // Without Run in WSL, "/home/me/x" is a Windows path without a drive letter, as before.
    expect(issues({ action: "deletePath", path: "/home/me/x" })[0]).toMatch(/Path must be absolute/);
  });
});

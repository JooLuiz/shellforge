import { describe, expect, it } from "vitest";
import type { ActionStep, AppConfig } from "../../../../shared/types";
import type { ActionEditorDraft } from "../types";
import { validateActionEditorDraft } from "./actionEditorValidation";

const baseConfig = { actionRunner: {} } as unknown as AppConfig;

function validateShellStep(stepFields: Partial<ActionStep>) {
  const draft: ActionEditorDraft = {
    actionName: "MyAction",
    actionConfig: { steps: [{ action: "shell", command: "echo ok", ...stepFields }] },
    customActionUi: { availableOnCLI: false, favorite: false, aliases: [] },
  } as ActionEditorDraft;

  return validateActionEditorDraft(draft, baseConfig);
}

describe("shell step validation", () => {
  it("rejects forwardEnvToWsl without env", () => {
    const issues = validateShellStep({ forwardEnvToWsl: true });

    expect(issues.some((issue) => issue.fieldKey === "forwardEnvToWsl")).toBe(true);
  });

  it("rejects forwardEnvToWsl with an empty env", () => {
    const issues = validateShellStep({ forwardEnvToWsl: true, env: {} });

    expect(issues.some((issue) => issue.fieldKey === "forwardEnvToWsl")).toBe(true);
  });

  it("rejects nested env values", () => {
    const issues = validateShellStep({ env: { TOKEN: { nested: "a" } } });

    expect(issues.some((issue) => issue.fieldKey === "env")).toBe(true);
  });

  it("rejects outputFormat without storeAs", () => {
    for (const missingStoreAs of [{}, { storeAs: "" }]) {
      const issues = validateShellStep({ outputFormat: "json", ...missingStoreAs });

      expect(issues.some((issue) => issue.fieldKey === "outputFormat")).toBe(true);
    }
  });

  it("accepts outputFormat with storeAs, and an empty outputFormat without it", () => {
    expect(validateShellStep({ outputFormat: "json", storeAs: "result" })).toEqual([]);
    expect(validateShellStep({ outputFormat: "" })).toEqual([]);
  });

  it("accepts an empty env value", () => {
    const issues = validateShellStep({ env: { HTTP_PROXY: "" }, forwardEnvToWsl: true });

    expect(issues).toEqual([]);
  });

  it("rejects env names that are empty or contain =", () => {
    for (const env of [{ "": "a" }, { "A=B": "a" }]) {
      const issues = validateShellStep({ env });

      expect(issues.filter((issue) => issue.fieldKey === "env")).toHaveLength(1);
    }
  });

  it("rejects liveOutput together with secret", () => {
    const issues = validateShellStep({ liveOutput: true, secret: true });

    expect(issues.filter((issue) => issue.fieldKey === "liveOutput")).toHaveLength(1);
  });

  it("accepts liveOutput without secret, and secret without liveOutput", () => {
    expect(validateShellStep({ liveOutput: true })).toEqual([]);
    expect(validateShellStep({ liveOutput: false, secret: true })).toEqual([]);
  });
});

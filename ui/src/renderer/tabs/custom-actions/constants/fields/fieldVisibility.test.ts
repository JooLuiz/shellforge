import { describe, expect, it } from "vitest";
import type { ActionStep } from "../../../../../shared/types";
import type { StepFieldDefinition } from "../../types";
import { browserAutomationStepFields } from "./browserAutomationFields";
import { controlFlowStepFields } from "./controlFlowFields";
import { integrationStepFields } from "./integrationFields";
import { pathStepFields } from "./pathFields";
import { getFieldDefinitions } from "../../components/editor/stepFieldDefinitions";

function visibility(
  fields: Record<string, StepFieldDefinition[]>,
  stepType: string,
  fieldKey: string,
): (step: ActionStep) => boolean {
  const field = fields[stepType]?.find((definition) => definition.key === fieldKey);
  if (!field?.visibleWhen) {
    throw new Error(`${stepType}.${fieldKey} has no visibleWhen`);
  }
  return field.visibleWhen;
}

describe("pathStepFields visibility", () => {
  const isMaxDepthVisible = visibility(pathStepFields, "listPaths", "maxDepth");

  it("shows maxDepth for recursive listings or an existing value", () => {
    expect(isMaxDepthVisible({ action: "listPaths", recursive: true })).toBe(true);
    expect(isMaxDepthVisible({ action: "listPaths", maxDepth: 2 })).toBe(true);
  });

  it("hides maxDepth for flat listings", () => {
    expect(isMaxDepthVisible({ action: "listPaths" })).toBe(false);
    expect(isMaxDepthVisible({ action: "listPaths", recursive: false })).toBe(false);
  });
});

describe("controlFlowStepFields visibility", () => {
  it("toggles list and count for forEach", () => {
    const isListVisible = visibility(controlFlowStepFields, "forEach", "list");
    const isCountVisible = visibility(controlFlowStepFields, "forEach", "count");

    expect(isListVisible({ action: "forEach", list: [] })).toBe(true);
    expect(isCountVisible({ action: "forEach", list: [] })).toBe(false);
    expect(isListVisible({ action: "forEach", count: 3 })).toBe(false);
    expect(isCountVisible({ action: "forEach", count: 3 })).toBe(true);
  });

  it("shows storeFailuresAs when continuing on error or already set", () => {
    const isVisible = visibility(controlFlowStepFields, "forEach", "storeFailuresAs");

    expect(isVisible({ action: "forEach", continueOnError: true })).toBe(true);
    expect(isVisible({ action: "forEach", storeFailuresAs: "failures" })).toBe(true);
    expect(isVisible({ action: "forEach", continueOnError: false })).toBe(false);
  });

  it("shows the ifElse condition only when one exists", () => {
    const isVisible = visibility(controlFlowStepFields, "ifElse", "condition");

    expect(isVisible({ action: "ifElse", condition: { and: [] } })).toBe(true);
    expect(isVisible({ action: "ifElse", left: "x" })).toBe(false);
  });

  it("shows the while condition only when one exists and hides its flat condition keys", () => {
    const isVisible = visibility(controlFlowStepFields, "while", "condition");

    expect(isVisible({ action: "while", condition: { and: [] } })).toBe(true);
    expect(isVisible({ action: "while", left: "x" })).toBe(false);

    const keys = getFieldDefinitions({ action: "while", left: "a", operator: "eq", right: "b", flags: "i", steps: [] }).map(
      (field) => field.key,
    );
    expect(keys).toEqual(["maxIterations", "as"]);
  });

  it("gives while maxIterations a 1000 placeholder and break/continue no fields", () => {
    const maxIterations = controlFlowStepFields.while.find((field) => field.key === "maxIterations");
    expect(maxIterations?.placeholder).toBe("1000");
    expect(controlFlowStepFields.break).toEqual([]);
    expect(controlFlowStepFields.continue).toEqual([]);
  });
});

describe("integrationStepFields apiRequest visibility", () => {
  it("shows the form field for body methods or an existing form", () => {
    const isFormVisible = visibility(integrationStepFields, "apiRequest", "form");

    expect(isFormVisible({ action: "apiRequest", method: "post" })).toBe(true);
    expect(isFormVisible({ action: "apiRequest", method: "PATCH" })).toBe(true);
    expect(isFormVisible({ action: "apiRequest" })).toBe(false);
    expect(isFormVisible({ action: "apiRequest", method: "HEAD" })).toBe(false);
    expect(isFormVisible({ action: "apiRequest", method: "options" })).toBe(false);
    expect(isFormVisible({ action: "apiRequest", method: 5 })).toBe(false);
    expect(isFormVisible({ action: "apiRequest", method: "GET", form: {} })).toBe(true);
  });

  it("makes saveTo and saveToDir mutually exclusive", () => {
    const isSaveToVisible = visibility(integrationStepFields, "apiRequest", "saveTo");
    const isSaveToDirVisible = visibility(integrationStepFields, "apiRequest", "saveToDir");

    expect(isSaveToVisible({ action: "apiRequest" })).toBe(true);
    expect(isSaveToDirVisible({ action: "apiRequest" })).toBe(true);
    expect(isSaveToVisible({ action: "apiRequest", saveToDir: "out" })).toBe(false);
    expect(isSaveToDirVisible({ action: "apiRequest", saveTo: "out/a.zip" })).toBe(false);
  });

  it("shows fileName with saveToDir or an existing fileName", () => {
    const isVisible = visibility(integrationStepFields, "apiRequest", "fileName");

    expect(isVisible({ action: "apiRequest", saveToDir: "out" })).toBe(true);
    expect(isVisible({ action: "apiRequest", fileName: "a.zip" })).toBe(true);
    expect(isVisible({ action: "apiRequest" })).toBe(false);
  });

  it("shows secretPaths for secret responses or an existing list", () => {
    const isVisible = visibility(integrationStepFields, "apiRequest", "secretPaths");

    expect(isVisible({ action: "apiRequest", secret: true })).toBe(true);
    expect(isVisible({ action: "apiRequest", secretPaths: ["token"] })).toBe(true);
    expect(isVisible({ action: "apiRequest", secret: false })).toBe(false);
  });
});

describe("integrationStepFields shell visibility", () => {
  it("toggles command and commands", () => {
    const isCommandVisible = visibility(integrationStepFields, "shell", "command");
    const isCommandsVisible = visibility(integrationStepFields, "shell", "commands");

    expect(isCommandVisible({ action: "shell" })).toBe(true);
    expect(isCommandsVisible({ action: "shell" })).toBe(false);
    expect(isCommandVisible({ action: "shell", commands: ["a"] })).toBe(false);
    expect(isCommandsVisible({ action: "shell", commands: ["a"] })).toBe(true);
  });
});

describe("browserAutomationStepFields visibility", () => {
  it("shows the iframe selector only with a non-empty selector", () => {
    const fieldsWithIframe = Object.entries(browserAutomationStepFields).filter(([, fields]) =>
      fields.some((field) => field.key === "iframe" && field.visibleWhen),
    );
    expect(fieldsWithIframe.length).toBeGreaterThan(0);

    fieldsWithIframe.forEach(([stepType]) => {
      const isVisible = visibility(browserAutomationStepFields, stepType, "iframe");

      expect(isVisible({ action: stepType, selector: "#app" })).toBe(true);
      expect(isVisible({ action: stepType, selector: "" })).toBe(false);
      expect(isVisible({ action: stepType })).toBe(false);
    });
  });
});

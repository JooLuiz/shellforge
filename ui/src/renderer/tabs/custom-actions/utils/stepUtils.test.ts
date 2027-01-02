import { describe, expect, it } from "vitest";
import type { ActionConfig, ActionStep } from "../../../../shared/types";
import {
  cloneActionConfig,
  createEmptyStep,
  getActionSteps,
  isActionStep,
  isRecord,
  parseLooseValue,
  updateStepValue,
} from "./stepUtils";

describe("step helpers", () => {
  it("detects action steps and records", () => {
    expect(isActionStep({ action: "wait" })).toBe(true);
    expect(isActionStep({ action: 1 })).toBe(false);
    expect(isActionStep(null)).toBe(false);
    expect(isRecord({ key: "value" })).toBe(true);
    expect(isRecord([])).toBe(false);
  });

  it("clones action config and filters invalid steps", () => {
    const actionConfig: ActionConfig = {
      steps: [{ action: "wait", ms: 1 }, { invalid: true } as unknown as ActionStep],
    };

    expect(cloneActionConfig(actionConfig)).toEqual(actionConfig);
    expect(getActionSteps({ steps: "invalid" } as unknown as ActionConfig)).toEqual([]);
    expect(getActionSteps(actionConfig)).toEqual([{ action: "wait", ms: 1 }]);
  });

  it("creates empty steps for supported action types", () => {
    expect(createEmptyStep("navigate")).toEqual({ action: "navigate", url: "" });
    expect(createEmptyStep("type")).toEqual({ action: "type", selector: "", value: "" });
    expect(createEmptyStep("click")).toEqual({ action: "click", selector: "" });
    expect(createEmptyStep("wait")).toEqual({ action: "wait", ms: 1000 });
    expect(createEmptyStep("waitForPageState")).toEqual({
      action: "waitForPageState",
      selector: "",
    });
    expect(createEmptyStep("forEachElement")).toEqual({
      action: "forEachElement",
      selector: "",
      steps: [],
    });
    expect(createEmptyStep("apiRequest")).toEqual({ action: "apiRequest", method: "GET", url: "" });
    expect(createEmptyStep("setVariable")).toEqual({ action: "setVariable", source: "", storeAs: "" });
    expect(createEmptyStep("shell")).toEqual({ action: "shell", command: "" });
    expect(createEmptyStep("getArguments")).toEqual({ action: "getArguments", required: [] });
    expect(createEmptyStep("invokeAction")).toEqual({ action: "invokeAction", name: "" });
    expect(createEmptyStep("tryCatch")).toEqual({ action: "tryCatch", try: [] });
    expect(createEmptyStep("forEach")).toEqual({ action: "forEach", list: [], steps: [] });
    expect(createEmptyStep("ifElse")).toEqual({
      action: "ifElse",
      left: "",
      operator: "eq",
      right: "",
      then: [],
      else: [],
    });
    expect(createEmptyStep("writeFile")).toEqual({ action: "writeFile", path: "", content: "" });
    expect(createEmptyStep("readFile")).toEqual({
      action: "readFile",
      path: "",
      format: "text",
      storeAs: "",
    });
    expect(createEmptyStep("transform")).toEqual({ action: "transform", expression: "", storeAs: "" });
    expect(createEmptyStep("fail")).toEqual({ action: "fail" });
    expect(createEmptyStep("log")).toEqual({ action: "log", message: "" });
    expect(createEmptyStep("unknown")).toEqual({ action: "unknown" });
    expect(createEmptyStep("while")).toEqual({ action: "while", left: "", operator: "eq", right: "", steps: [] });
    expect(createEmptyStep("break")).toEqual({ action: "break" });
    expect(createEmptyStep("continue")).toEqual({ action: "continue" });
  });

  it("removes an emptied optional field only when removeWhenEmpty is set", () => {
    const transformStep: ActionStep = { action: "transform", expression: "1", storeAs: "x", timeoutMs: 5 };
    const withoutTimeout: ActionStep = { action: "transform", expression: "1", storeAs: "x" };

    expect(updateStepValue(transformStep, "timeoutMs", "number", "", true)).toEqual(withoutTimeout);
    expect(updateStepValue(transformStep, "timeoutMs", "number", "  ", true)).toEqual(withoutTimeout);
    expect(updateStepValue(transformStep, "timeoutMs", "number", "500", true)).toEqual({
      ...transformStep,
      timeoutMs: 500,
    });
    expect(updateStepValue(transformStep, "timeoutMs", "number", "")).toEqual({
      ...transformStep,
      timeoutMs: 0,
    });
  });

  it("updates step values by field type", () => {
    const baseStep: ActionStep = { action: "setVariable", source: "", storeAs: "" };

    expect(updateStepValue(baseStep, "source", "string", "value")).toEqual({
      ...baseStep,
      source: "value",
    });
    expect(updateStepValue(baseStep, "count", "number", "12")).toEqual({
      ...baseStep,
      count: 12,
    });
    expect(updateStepValue(baseStep, "count", "number", "not-a-number")).toEqual({
      ...baseStep,
      count: 0,
    });
    expect(updateStepValue(baseStep, "enabled", "boolean", "true")).toEqual({
      ...baseStep,
      enabled: true,
    });
    expect(updateStepValue(baseStep, "required", "stringArray", "a, b ,c")).toEqual({
      ...baseStep,
      required: ["a", "b", "c"],
    });
    expect(updateStepValue(baseStep, "payload", "object", '{"token":"abc"}')).toEqual({
      ...baseStep,
      payload: { token: "abc" },
    });
    expect(updateStepValue(baseStep, "payload", "object", "[]")).toBe(baseStep);
    expect(updateStepValue(baseStep, "outputFormat", "select", "json")).toEqual({
      ...baseStep,
      outputFormat: "json",
    });
    expect(
      updateStepValue({ ...baseStep, outputFormat: "json" }, "outputFormat", "select", ""),
    ).toEqual(baseStep);
    expect(updateStepValue(baseStep, "payload", "json", "not-json")).toBe(baseStep);
    expect(updateStepValue(baseStep, "payload", "json", '["a"]')).toEqual({
      ...baseStep,
      payload: ["a"],
    });
  });

  it("parses loose values with JSON fallback", () => {
    expect(parseLooseValue("")).toBe("");
    expect(parseLooseValue('{"enabled":true}')).toEqual({ enabled: true });
    expect(parseLooseValue("plain-text")).toBe("plain-text");
  });
});

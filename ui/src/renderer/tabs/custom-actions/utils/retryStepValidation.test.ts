import { describe, expect, it } from "vitest";
import type { ActionStep, AppConfig } from "../../../../shared/types";
import type { ActionEditorDraft } from "../types";
import { validateActionEditorDraft } from "./actionEditorValidation";

const baseConfig = { actionRunner: {} } as unknown as AppConfig;

function retryIssues(step: ActionStep): { fieldKey: string; message: string }[] {
  const draft = {
    actionName: "MyAction",
    actionConfig: { steps: [step] },
    customActionUi: { availableOnCLI: false, favorite: false, aliases: [] },
  } as ActionEditorDraft;

  return validateActionEditorDraft(draft, baseConfig)
    .filter(({ fieldKey }) => String(fieldKey).startsWith("retry"))
    .map(({ fieldKey, message }) => ({ fieldKey: String(fieldKey), message }));
}

const shell = (retry: unknown): ActionStep => ({ action: "shell", command: "echo hi", retry });

describe("retry step validation", () => {
  it("accepts valid retries and steps without retry", () => {
    expect(retryIssues({ action: "shell", command: "echo hi" })).toEqual([]);
    expect(retryIssues(shell({ times: 2 }))).toEqual([]);
    expect(retryIssues(shell({ times: 3, delayMs: 0, backoff: "fixed" }))).toEqual([]);
    expect(retryIssues(shell({ times: 3, delayMs: 500, backoff: "exponential", maxDelayMs: 4000 }))).toEqual([]);
    expect(retryIssues({ action: "invokeAction", name: "child", retry: { times: 1 } })).toEqual([]);
  });

  it("rejects retry on unsupported actions on the toggle", () => {
    const [issue] = retryIssues({ action: "transform", expression: "1", storeAs: "x", retry: { times: 1 } });
    expect(issue?.fieldKey).toBe("retry");
    expect(issue?.message).toMatch(/not supported on transform steps/);
  });

  it.each([
    [null, "retry", /must be an object/],
    [{ times: 2, delay: 5 }, "retry", /unknown key "delay"/],
    [{}, "retry.times", /Retries must be a whole number from 1 to 100/],
    [{ times: 0 }, "retry.times", /Retries must be/],
    [{ times: "abc" }, "retry.times", /Retries must be/],
    [{ times: 2, delayMs: -5 }, "retry.delayMs", /Delay must be/],
    [{ times: 2, delayMs: "1e3" }, "retry.delayMs", /Delay must be/],
    [{ times: 2, backoff: "random" }, "retry.backoff", /Backoff must be one of/],
    [{ times: 2, maxDelayMs: 5000 }, "retry.backoff", /only applies to linear or exponential/],
    [{ times: 2, backoff: "linear", maxDelayMs: 10 }, "retry.maxDelayMs", /from the delay \(1000\)/],
  ])("flags %j on %s", (retry, fieldKey, expected) => {
    const issues = retryIssues(shell(retry));
    expect(issues).toHaveLength(1);
    expect(issues[0]?.fieldKey).toBe(fieldKey);
    expect(issues[0]?.message).toMatch(expected);
  });

  it("rejects retry on invokeAction with continueOnError on the toggle", () => {
    const [issue] = retryIssues({ action: "invokeAction", name: "child", continueOnError: true, retry: { times: 1 } });
    expect(issue?.fieldKey).toBe("retry");
    expect(issue?.message).toMatch(/Continue on error/);
  });
});

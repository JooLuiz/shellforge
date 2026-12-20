import { describe, expect, it } from "vitest";
import type { ActionStep } from "../../../../shared/types";
import { setRetryEnabled, setRetryField } from "./retryStepUpdates";
import { getFieldDefinitions } from "../components/editor/stepFieldDefinitions";

const shell: ActionStep = { action: "shell", command: "echo hi" };

describe("setRetryEnabled", () => {
  it("adds the default retry and removes it again", () => {
    const enabled = setRetryEnabled(shell, true);
    expect(enabled.retry).toEqual({ times: 2, delayMs: 1000 });
    expect("retry" in setRetryEnabled(enabled, false)).toBe(false);
  });

  it("keeps an existing retry when enabled again", () => {
    const step = { ...shell, retry: { times: 5 } };
    expect(setRetryEnabled(step, true)).toBe(step);
  });
});

describe("setRetryField", () => {
  const withRetry = { ...shell, retry: { times: 2, delayMs: 1000 } };

  it("stores typed numbers as numbers and keeps other text for validation", () => {
    expect(setRetryField(withRetry, "times", "4").retry).toEqual({ times: 4, delayMs: 1000 });
    expect(setRetryField(withRetry, "times", " 12 ").retry).toEqual({ times: 12, delayMs: 1000 });
    expect(setRetryField(withRetry, "times", "4x").retry).toEqual({ times: "4x", delayMs: 1000 });
  });

  it.each(["1e3", "0x1f", "-5", "2.5"])("keeps %s as typed instead of converting it", (typed) => {
    expect(setRetryField(withRetry, "delayMs", typed).retry).toEqual({ times: 2, delayMs: typed });
  });

  it("removes an emptied optional field but keeps an empty times", () => {
    expect(setRetryField(withRetry, "delayMs", "").retry).toEqual({ times: 2 });
    expect(setRetryField(withRetry, "times", "").retry).toEqual({ times: "", delayMs: 1000 });
  });

  it("drops maxDelayMs when switching back to fixed backoff", () => {
    const exponential = { ...shell, retry: { times: 2, backoff: "exponential", maxDelayMs: 8000 } };
    expect(setRetryField(exponential, "backoff", "linear").retry).toEqual({
      times: 2,
      backoff: "linear",
      maxDelayMs: 8000,
    });
    expect(setRetryField(exponential, "backoff", "fixed").retry).toEqual({ times: 2, backoff: "fixed" });
  });
});

describe("retry field visibility", () => {
  const keysOf = (step: ActionStep): string[] => getFieldDefinitions(step).map((field) => field.key);

  it("hides retry from generic fields on retryable actions", () => {
    expect(keysOf({ ...shell, retry: { times: 1 } })).not.toContain("retry");
  });

  it("shows a stray retry as JSON on other actions", () => {
    expect(keysOf({ action: "log", message: "x", retry: { times: 1 } })).toContain("retry");
  });
});

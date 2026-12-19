import { describe, expect, it } from "vitest";
import type { ActionStep, StepPath } from "../../../../shared/types";
import { validateApiFormStepFields } from "./apiFormStepValidation";

const PATH: StepPath = [{ arrayKey: "steps", stepIndex: 0 }];

function formIssue(extra: Partial<ActionStep>) {
  const step = { action: "apiRequest", url: "https://x.test", ...extra } as ActionStep;
  return validateApiFormStepFields(step, PATH)[0] ?? null;
}

describe("apiRequest form validation", () => {
  it("accepts form fields on methods that send a body", () => {
    expect(formIssue({ method: "POST", form: { grant_type: "refresh_token", count: 2, keep: true, scope: ["a", "b"] } })).toBeNull();
    expect(formIssue({ method: "patch", form: { a: "{{env.X}}" } })).toBeNull();
  });

  it("returns nothing without form or with an empty form", () => {
    expect(formIssue({})).toBeNull();
    expect(formIssue({ form: {} })).toBeNull();
    expect(formIssue({ method: "POST", form: {}, body: { a: 1 } })).toBeNull();
  });

  it("rejects a form that is not a list of fields", () => {
    expect(formIssue({ method: "POST", form: "a=1" })?.message).toMatch(/must be a list of field names and values/);
    expect(formIssue({ method: "POST", form: ["a"] })?.message).toMatch(/must be a list of field names and values/);
  });

  it("rejects nested values", () => {
    const issue = formIssue({ method: "POST", form: { nested: { a: 1 } } });
    expect(issue?.fieldKey).toBe("form");
    expect(issue?.message).toMatch(/"nested" must be text, a number, true\/false or a list of them/);
    expect(formIssue({ method: "POST", form: { list: [1, { a: 1 }] } })?.message).toMatch(/"list" must be/);
  });

  it("rejects form together with body", () => {
    expect(formIssue({ method: "POST", form: { a: "1" }, body: { b: 2 } })?.message).toMatch(/can't be used together/);
  });

  it("accepts one context or env placeholder, still checking body and method", () => {
    expect(formIssue({ method: "POST", form: "{{context.oauthForm}}" })).toBeNull();
    expect(formIssue({ method: "POST", form: " {{ env.FORM }} " })).toBeNull();
    expect(formIssue({ method: "POST", form: "a={{env.X}}" })?.message).toMatch(/or one \{\{context\.\*\}\}\/\{\{env\.\*\}\} placeholder/);
    expect(formIssue({ form: "{{context.oauthForm}}" })?.message).toMatch(/need a method that sends a body/);
    expect(formIssue({ method: "POST", form: "{{context.f}}", body: { a: 1 } })?.message).toMatch(/can't be used together/);
  });

  it("rejects a Content-Type header that isn't form-encoded", () => {
    expect(formIssue({ method: "POST", form: { a: "1" }, headers: { "Content-Type": "application/json" } })?.message).toMatch(
      /Headers set Content-Type to "application\/json"/,
    );
    expect(formIssue({ method: "POST", form: { a: "1" }, headers: { "content-type": "Application/X-WWW-Form-Urlencoded; charset=UTF-8" } })).toBeNull();
    expect(formIssue({ method: "POST", form: { a: "1" }, headers: { "Content-Type": "{{context.ct}}" } })).toBeNull();
    expect(formIssue({ method: "POST", form: {}, body: { a: 1 }, headers: { "Content-Type": "application/json" } })).toBeNull();
  });

  it("rejects form on methods without a body, including the default GET", () => {
    expect(formIssue({ form: { a: "1" } })?.message).toMatch(/need a method that sends a body \(not GET, HEAD, OPTIONS\)/);
    expect(formIssue({ method: "OPTIONS", form: { a: "1" } })?.message).toMatch(/need a method that sends a body/);
  });
});

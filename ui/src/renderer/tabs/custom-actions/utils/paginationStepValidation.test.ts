import { describe, expect, it } from "vitest";
import type { ActionStep, StepPath } from "../../../../shared/types";
import { validatePaginationStepFields } from "./paginationStepValidation";

const PATH: StepPath = [{ arrayKey: "steps", stepIndex: 0 }];
const TOKEN = { tokenPath: "nextPageToken", tokenParam: "nextPageToken" };

function issueOf(paginate: unknown, extra: Partial<ActionStep> = {}) {
  const step = { action: "apiRequest", url: "https://x.test", paginate, ...extra } as ActionStep;
  return validatePaginationStepFields(step, PATH)[0] ?? null;
}

describe("paginate step validation", () => {
  it("accepts valid token and link configs", () => {
    expect(issueOf({ ...TOKEN })).toBeNull();
    expect(issueOf({ type: "token", ...TOKEN, itemsPath: "issues", stopPath: "isLast", maxPages: 1000, onMaxPages: "stop" })).toBeNull();
    expect(issueOf({ type: "link" })).toBeNull();
    expect(issueOf({ ...TOKEN, tokenIn: "body" }, { method: "POST", body: { jql: "x" } })).toBeNull();
  });

  it("returns nothing when paginate is not set", () => {
    expect(validatePaginationStepFields({ action: "apiRequest", url: "x" }, PATH)).toEqual([]);
  });

  it("rejects paginate on other steps", () => {
    const issues = validatePaginationStepFields({ action: "shell", command: "x", paginate: {} }, PATH);
    expect(issues[0]?.fieldKey).toBe("paginate");
  });

  it.each([
    [true, "paginate", /must be an object/],
    [{ ...TOKEN, extra: 1 }, "paginate", /unknown key "extra"/],
    [{ type: "offset" }, "paginate.type", /must be one of: token, link/],
    [{ tokenParam: "t" }, "paginate.tokenPath", /Token path is required/],
    [{ tokenPath: "t" }, "paginate.tokenParam", /Token parameter is required/],
    [{ ...TOKEN, itemsPath: "" }, "paginate.itemsPath", /must not be empty/],
    [{ ...TOKEN, stopPath: "{{context.x}}" }, "paginate.stopPath", /can't use templates/],
    [{ ...TOKEN, tokenIn: "header" }, "paginate.tokenIn", /must be one of: query, body/],
    [{ type: "link", tokenParam: "x" }, "paginate.type", /Token parameter only applies to token pagination/],
    [{ type: "link", tokenPath: "" }, "paginate.type", /Token path only applies to token pagination/],
    [{ ...TOKEN, maxPages: 0 }, "paginate.maxPages", /from 1 to 1000/],
    [{ ...TOKEN, maxPages: "12x" }, "paginate.maxPages", /from 1 to 1000/],
    [{ ...TOKEN, onMaxPages: "warn" }, "paginate.onMaxPages", /must be one of: fail, stop/],
  ])("flags %j on %s", (paginate, fieldKey, message) => {
    const issue = issueOf(paginate);
    expect(issue?.fieldKey).toBe(fieldKey);
    expect(issue?.message).toMatch(message);
  });

  it("requires a body method and a JSON object body when the token goes in the body", () => {
    expect(issueOf({ ...TOKEN, tokenIn: "body" }, { body: { a: 1 } })?.message).toMatch(/method with a body/);
    expect(issueOf({ ...TOKEN, tokenIn: "body" }, { method: "POST" })?.message).toMatch(/Body \(JSON\) to be an object/);
    expect(issueOf({ ...TOKEN, tokenIn: "body" }, { method: "POST", form: { q: "x" } })?.message).toMatch(/can't be used with Form fields; send it in the query/);
    expect(issueOf({ ...TOKEN, tokenIn: "body" }, { method: "POST", form: "{{context.f}}" })?.message).toMatch(/can't be used with Form fields/);
    expect(issueOf({ ...TOKEN }, { method: "POST", form: { q: "x" } })).toBeNull();
  });

  it("rejects paginate with method HEAD in any case", () => {
    for (const method of ["HEAD", "head", "Head"]) {
      const issue = issueOf({ ...TOKEN }, { method });
      expect(issue?.fieldKey).toBe("paginate");
      expect(issue?.message).toMatch(/can't be used with method HEAD/);
    }
    expect(issueOf({ type: "link" }, { method: "GET" })).toBeNull();
  });
});

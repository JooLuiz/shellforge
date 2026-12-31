import { describe, expect, it } from "vitest";
import type { ActionStep } from "../../../../shared/types";
import { formatSetWebStorageSummary, summarizeStep } from "./stepSummary";

describe("formatSetWebStorageSummary", () => {
  it("returns empty string when no storage targets are configured", () => {
    const step: ActionStep = { action: "setWebStorage" };

    expect(formatSetWebStorageSummary(step)).toBe("");
  });

  it("returns a single storage target label", () => {
    const step: ActionStep = {
      action: "setWebStorage",
      localStorage: { token: "abc" },
    };

    expect(formatSetWebStorageSummary(step)).toBe("localStorage");
  });

  it("joins two storage targets with and", () => {
    const step: ActionStep = {
      action: "setWebStorage",
      localStorage: { token: "abc" },
      cookies: [{ name: "session", value: "xyz" }],
    };

    expect(formatSetWebStorageSummary(step)).toBe("localStorage and cookies");
  });

  it("joins three storage targets with commas and and", () => {
    const step: ActionStep = {
      action: "setWebStorage",
      localStorage: { token: "abc" },
      sessionStorage: { sessionId: "123" },
      cookies: [{ name: "session", value: "xyz" }],
    };

    expect(formatSetWebStorageSummary(step)).toBe("localStorage, sessionStorage and cookies");
  });
});

describe("summarizeStep", () => {
  it("returns empty summary for closeBrowser", () => {
    expect(summarizeStep({ action: "closeBrowser" })).toBe("");
  });

  it("returns empty summary for getArguments", () => {
    expect(summarizeStep({ action: "getArguments", required: ["username"] })).toBe("");
  });

  it("keeps navigate summary unchanged", () => {
    expect(summarizeStep({ action: "navigate", url: "https://example.com" })).toBe(
      "url: https://example.com",
    );
  });

  it("keeps apiRequest summary unchanged", () => {
    expect(
      summarizeStep({ action: "apiRequest", method: "POST", url: "https://example.com/api" }),
    ).toBe("POST https://example.com/api");
  });

  it("formats invokeAction summary with action prefix", () => {
    expect(summarizeStep({ action: "invokeAction", name: "loginAction" })).toBe(
      "action: loginAction",
    );
  });

  it("delegates setWebStorage summary formatting", () => {
    expect(
      summarizeStep({
        action: "setWebStorage",
        sessionStorage: { sessionId: "123" },
        cookies: [{ name: "session", value: "xyz" }],
      }),
    ).toBe("sessionStorage and cookies");
  });

  it("summarizes additional step types", () => {
    expect(summarizeStep({ action: "type", value: "hello" })).toBe("value: hello");
    expect(summarizeStep({ action: "click", selector: "#btn" })).toBe("selector: #btn");
    expect(summarizeStep({ action: "wait", ms: 250 })).toBe("250ms");
    expect(summarizeStep({ action: "waitForPageState", selector: "#ready" })).toBe(
      "selector: #ready",
    );
    expect(summarizeStep({ action: "waitForPageState", urlContains: "/home" })).toBe(
      "urlContains: /home",
    );
    expect(summarizeStep({ action: "waitForPageState", waitForLoading: true })).toBe(
      "loading overlay",
    );
    expect(summarizeStep({ action: "waitForPageState" })).toBe("page state");
    expect(summarizeStep({ action: "shell", command: "echo hi" })).toBe("echo hi");
    expect(summarizeStep({ action: "setVariable", source: "a", storeAs: "b" })).toBe("a -> b");
    expect(summarizeStep({ action: "forEachElement", selector: ".item" })).toBe(
      "selector: .item",
    );
    expect(summarizeStep({ action: "forEach", list: [1, 2] })).toBe("list: 2 item(s)");
    expect(summarizeStep({ action: "forEach", count: 3 })).toBe("count: 3");
    expect(summarizeStep({ action: "forEach", list: [1], continueOnError: true })).toBe(
      "list: 1 item(s), continue on error",
    );
    expect(summarizeStep({ action: "fail", message: "no workspace" })).toBe("message: no workspace");
    expect(summarizeStep({ action: "fail" })).toBe("fail");
    expect(summarizeStep({ action: "log", message: "Found 3" })).toBe("[info] Found 3");
    expect(summarizeStep({ action: "log", level: "warn", message: "careful" })).toBe("[warn] careful");
    expect(summarizeStep({ action: "tryCatch", try: [] })).toBe("try/catch block");
    expect(summarizeStep({ action: "ifElse", left: "a", operator: "eq" })).toBe("eq: a");
    expect(summarizeStep({ action: "writeFile", path: "/tmp/out.txt" })).toBe(
      "path: /tmp/out.txt",
    );
    expect(
      summarizeStep({ action: "readFile", format: "json", path: "/tmp/in.json", storeAs: "data" }),
    ).toBe("json: /tmp/in.json -> data");
    expect(summarizeStep({ action: "readFile", path: "/tmp/in.txt", storeAs: "t" })).toBe(
      "text: /tmp/in.txt -> t",
    );
    expect(
      summarizeStep({ action: "transform", expression: "context.items\n  .length", storeAs: "count" }),
    ).toBe("context.items .length -> count");
    expect(
      summarizeStep({
        action: "transform",
        expression: "context.issues.filter((issue) => issue.key).map((issue) => issue.key)",
        storeAs: "keys",
      }),
    ).toBe("context.issues.filter((issue) => issue.… -> keys");
    expect(summarizeStep({ action: "customAction" })).toBe("customAction");
  });

  it("summarizes while, break and continue", () => {
    expect(
      summarizeStep({ action: "while", left: "{{context.status}}", operator: "neq", right: "done", maxIterations: 100 }),
    ).toBe("while status neq done (max 100)");
    expect(summarizeStep({ action: "while", left: "{{ context.job.id }}", operator: "exists" })).toBe(
      "while job.id exists (max 1000)",
    );
    expect(summarizeStep({ action: "while", left: "x" })).toBe("while x eq (max 1000)");
    expect(
      summarizeStep({ action: "while", condition: { and: [{}, {}] }, maxIterations: 5 }),
    ).toBe("while and (2 rules) (max 5)");
    expect(summarizeStep({ action: "while", condition: { not: {} } })).toBe("while not (combined) (max 1000)");
    expect(summarizeStep({ action: "break" })).toBe("exit loop");
    expect(summarizeStep({ action: "continue" })).toBe("next iteration");
  });
});

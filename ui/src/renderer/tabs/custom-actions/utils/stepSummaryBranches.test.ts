import { describe, expect, it } from "vitest";
import type { ActionStep } from "../../../../shared/types";
import { formatSetWebStorageSummary, summarizeStep } from "./stepSummary";

describe("summarizeStep per step type", () => {
  it.each<[ActionStep, string]>([
    [{ action: "navigate" }, "url: "],
    [{ action: "type", value: "hello" }, "value: hello"],
    [{ action: "type" }, "value: "],
    [{ action: "click", selector: "#go" }, "selector: #go"],
    [{ action: "click" }, "selector: "],
    [{ action: "wait", ms: 250 }, "250ms"],
    [{ action: "wait" }, "ms"],
    [{ action: "apiRequest", url: "https://x" }, "GET https://x"],
    [{ action: "apiRequest" }, "GET "],
    [{ action: "shell", command: "echo hi" }, "echo hi"],
    [{ action: "shell" }, ""],
    [{ action: "setVariable", source: "a", storeAs: "b" }, "a -> b"],
    [{ action: "setVariable" }, " -> "],
    [{ action: "invokeAction", name: "child" }, "action: child"],
    [{ action: "invokeAction" }, "action: "],
    [{ action: "forEachElement", selector: ".row" }, "selector: .row"],
    [{ action: "forEachElement" }, "selector: "],
    [{ action: "tryCatch" }, "try/catch block"],
    [{ action: "someFutureAction" }, "someFutureAction"],
  ])("summarizes %o", (step, expected) => {
    expect(summarizeStep(step)).toBe(expected);
  });

  it("summarizes setWebStorage through the storage formatter", () => {
    expect(summarizeStep({ action: "setWebStorage", sessionStorage: { a: "1" } })).toBe(
      "sessionStorage",
    );
    expect(summarizeStep({ action: "setWebStorage", localStorage: {}, cookies: [] })).toBe("");
  });
});

describe("summarizeStep waitForPageState", () => {
  it("prefers the selector", () => {
    expect(
      summarizeStep({ action: "waitForPageState", selector: "#ok", urlContains: "/done" }),
    ).toBe("selector: #ok");
  });

  it("falls back to urlContains when selector is empty", () => {
    expect(
      summarizeStep({ action: "waitForPageState", selector: "", urlContains: "/done" }),
    ).toBe("urlContains: /done");
  });

  it("reports the loading overlay wait", () => {
    expect(
      summarizeStep({ action: "waitForPageState", urlContains: "", waitForLoading: true }),
    ).toBe("loading overlay");
  });

  it("uses a generic label when nothing is configured", () => {
    expect(summarizeStep({ action: "waitForPageState", waitForLoading: false })).toBe("page state");
    expect(summarizeStep({ action: "waitForPageState", selector: 5 })).toBe("page state");
  });
});

describe("summarizeStep forEach", () => {
  it("counts list items", () => {
    expect(summarizeStep({ action: "forEach", list: ["a", "b"] })).toBe("list: 2 item(s)");
  });

  it("shows the count and the continue-on-error flag", () => {
    expect(summarizeStep({ action: "forEach", count: 3, continueOnError: true })).toBe(
      "count: 3, continue on error",
    );
  });

  it("shows an empty count when neither list nor count is set", () => {
    expect(summarizeStep({ action: "forEach", list: "{{context.items}}" })).toBe("count: ");
  });
});

describe("summarizeStep fail and log", () => {
  it("shows the fail message or a fallback", () => {
    expect(summarizeStep({ action: "fail", message: "boom" })).toBe("message: boom");
    expect(summarizeStep({ action: "fail", message: "" })).toBe("fail");
    expect(summarizeStep({ action: "fail" })).toBe("fail");
  });

  it("shows the log level with an info default", () => {
    expect(summarizeStep({ action: "log", level: "warn", message: "careful" })).toBe(
      "[warn] careful",
    );
    expect(summarizeStep({ action: "log" })).toBe("[info] ");
  });
});

describe("summarizeStep ifElse", () => {
  it("summarizes legacy left/operator conditions", () => {
    expect(summarizeStep({ action: "ifElse", operator: "neq", left: "{{context.a}}" })).toBe(
      "neq: {{context.a}}",
    );
    expect(summarizeStep({ action: "ifElse" })).toBe("eq: ");
  });

  it("counts rules in and/or groups", () => {
    expect(
      summarizeStep({ action: "ifElse", condition: { and: [{}, {}] } }),
    ).toBe("and (2 rules)");
    expect(summarizeStep({ action: "ifElse", condition: { or: [{}] } })).toBe("or (1 rules)");
  });

  it("labels not and other combined conditions", () => {
    expect(summarizeStep({ action: "ifElse", condition: { not: { left: "x" } } })).toBe(
      "not (combined)",
    );
    expect(summarizeStep({ action: "ifElse", condition: { left: "x", operator: "eq" } })).toBe(
      "combined condition",
    );
    expect(summarizeStep({ action: "ifElse", condition: "invalid" })).toBe("combined condition");
  });
});

describe("summarizeStep file and path steps", () => {
  it("summarizes writeFile in path and append modes", () => {
    expect(summarizeStep({ action: "writeFile", path: "out.txt" })).toBe("path: out.txt");
    expect(summarizeStep({ action: "writeFile", path: "log.txt", append: true })).toBe(
      "append: log.txt",
    );
    expect(summarizeStep({ action: "writeFile" })).toBe("path: ");
  });

  it("summarizes listPaths with a default pattern", () => {
    expect(
      summarizeStep({ action: "listPaths", pattern: "*.log", path: "C:/logs", storeAs: "files" }),
    ).toBe("*.log in C:/logs -> files");
    expect(summarizeStep({ action: "listPaths", pattern: "" })).toBe("* in  -> ");
  });

  it("summarizes copyPath", () => {
    expect(summarizeStep({ action: "copyPath", from: "a", to: "b" })).toBe("a -> b");
    expect(summarizeStep({ action: "copyPath" })).toBe(" -> ");
  });

  it("summarizes deletePath with the recursive marker", () => {
    expect(summarizeStep({ action: "deletePath", path: "tmp" })).toBe("path: tmp");
    expect(summarizeStep({ action: "deletePath", path: "tmp", recursive: true })).toBe(
      "path: tmp (recursive)",
    );
    expect(summarizeStep({ action: "deletePath" })).toBe("path: ");
  });

  it("summarizes createDir", () => {
    expect(summarizeStep({ action: "createDir", path: "build" })).toBe("path: build");
    expect(summarizeStep({ action: "createDir" })).toBe("path: ");
  });

  it("summarizes readFile with a text default", () => {
    expect(
      summarizeStep({ action: "readFile", format: "json", path: "a.json", storeAs: "data" }),
    ).toBe("json: a.json -> data");
    expect(summarizeStep({ action: "readFile" })).toBe("text:  -> ");
  });
});

describe("summarizeStep transform", () => {
  it("collapses whitespace in the expression", () => {
    expect(
      summarizeStep({ action: "transform", expression: "  a\n  +   b ", storeAs: "sum" }),
    ).toBe("a + b -> sum");
  });

  it("truncates long expressions to 40 characters", () => {
    const expression = "x".repeat(60);
    const summary = summarizeStep({ action: "transform", expression, storeAs: "out" });

    expect(summary).toBe(`${"x".repeat(39)}… -> out`);
  });

  it("keeps an expression of exactly 40 characters", () => {
    const expression = "y".repeat(40);

    expect(summarizeStep({ action: "transform", expression, storeAs: "o" })).toBe(
      `${expression} -> o`,
    );
  });

  it("handles missing expression and storeAs", () => {
    expect(summarizeStep({ action: "transform" })).toBe(" -> ");
  });
});

describe("formatSetWebStorageSummary edge values", () => {
  it("ignores non-object storage and non-array cookies", () => {
    expect(
      formatSetWebStorageSummary({
        action: "setWebStorage",
        localStorage: "token=abc",
        sessionStorage: ["a"],
        cookies: { name: "x" },
      }),
    ).toBe("");
  });

  it("joins sessionStorage and cookies", () => {
    expect(
      formatSetWebStorageSummary({
        action: "setWebStorage",
        sessionStorage: { a: "1" },
        cookies: [{ name: "c", value: "v" }],
      }),
    ).toBe("sessionStorage and cookies");
  });
});

import { describe, expect, it } from "vitest";
import { formatRightForDisplay, normalizeRightForOperator, parseRightInput } from "./ifElseRightOperand";

describe("parseRightInput", () => {
  it("stores a JSON list as a list for in", () => {
    expect(parseRightInput(' ["prod", "staging"] ', "in")).toEqual(["prod", "staging"]);
  });

  it("keeps text for in when it is not a complete JSON list", () => {
    expect(parseRightInput('["prod", ', "in")).toBe('["prod", ');
    expect(parseRightInput("{{context.allowed}}", "in")).toBe("{{context.allowed}}");
    expect(parseRightInput("prod", "in")).toBe("prod");
  });

  it("never parses lists for other operators", () => {
    expect(parseRightInput('["a"]', "contains")).toBe('["a"]');
  });
});

describe("formatRightForDisplay", () => {
  it("shows a list as JSON and anything else as text", () => {
    expect(formatRightForDisplay(["a", 1])).toBe('["a",1]');
    expect(formatRightForDisplay("3")).toBe("3");
    expect(formatRightForDisplay(undefined)).toBe("");
  });
});

describe("normalizeRightForOperator", () => {
  it("keeps a list for in and turns it into JSON text for other operators", () => {
    expect(normalizeRightForOperator(["a"], "in")).toEqual(["a"]);
    expect(normalizeRightForOperator(["a"], "eq")).toBe('["a"]');
  });

  it("keeps text and fills in an empty value", () => {
    expect(normalizeRightForOperator("x", "contains")).toBe("x");
    expect(normalizeRightForOperator(undefined, "eq")).toBe("");
  });
});

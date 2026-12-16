import { describe, expect, it } from "vitest";
import { getLoopVariableNames, isValidForEachAsName } from "./loopVariables";

describe("loopVariables", () => {
  it("returns item and index for forEach and forEachElement without as", () => {
    expect(getLoopVariableNames({ action: "forEach", list: [] })).toEqual(["item", "index"]);
    expect(getLoopVariableNames({ action: "forEachElement", selector: ".row" })).toEqual(["item", "index"]);
  });

  it("returns <as> and <as>Index for forEach with a valid as", () => {
    expect(getLoopVariableNames({ action: "forEach", list: [], as: "ticket" })).toEqual(["ticket", "ticketIndex"]);
  });

  it("falls back to item and index when as is invalid", () => {
    expect(getLoopVariableNames({ action: "forEach", list: [], as: "my-ticket" })).toEqual(["item", "index"]);
    expect(getLoopVariableNames({ action: "forEach", list: [], as: "errorMessage" })).toEqual(["item", "index"]);
  });

  it("returns nothing for other steps", () => {
    expect(getLoopVariableNames({ action: "shell", as: "ticket" })).toEqual([]);
  });

  it("validates as names like the runner", () => {
    expect(isValidForEachAsName("_row2")).toBe(true);
    ["", "2nd", "a.b", "errorMessage", 5].forEach((value) => {
      expect(isValidForEachAsName(value)).toBe(false);
    });
  });
});

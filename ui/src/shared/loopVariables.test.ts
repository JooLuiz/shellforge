import { describe, expect, it } from "vitest";
import { getForEachFailureVariableName, getLoopVariableNames, isValidForEachAsName } from "./loopVariables";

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

  it("returns only the index for while", () => {
    expect(getLoopVariableNames({ action: "while", steps: [] })).toEqual(["index"]);
    expect(getLoopVariableNames({ action: "while", steps: [], as: "attempt" })).toEqual(["attemptIndex"]);
    expect(getLoopVariableNames({ action: "while", steps: [], as: "bad-name" })).toEqual(["index"]);
  });

  it("returns nothing for other steps", () => {
    expect(getLoopVariableNames({ action: "shell", as: "ticket" })).toEqual([]);
  });

  it("returns the failure variable only for forEach with continueOnError and a valid name", () => {
    const loop = { action: "forEach", list: [], continueOnError: true, storeFailuresAs: "failures" };
    expect(getForEachFailureVariableName(loop)).toBe("failures");
    expect(getForEachFailureVariableName({ ...loop, continueOnError: false })).toBeNull();
    expect(getForEachFailureVariableName({ ...loop, storeFailuresAs: "bad-name" })).toBeNull();
    expect(getForEachFailureVariableName({ ...loop, storeFailuresAs: undefined })).toBeNull();
    expect(getForEachFailureVariableName({ ...loop, action: "invokeAction" })).toBeNull();
    expect(getForEachFailureVariableName({ ...loop, storeFailuresAs: "item" })).toBeNull();
    expect(getForEachFailureVariableName({ ...loop, as: "ticket", storeFailuresAs: "ticketIndex" })).toBeNull();
    expect(getForEachFailureVariableName({ ...loop, as: "ticket", storeFailuresAs: "item" })).toBe("item");
  });

  it("validates as names like the runner", () => {
    expect(isValidForEachAsName("_row2")).toBe(true);
    ["", "2nd", "a.b", "errorMessage", 5].forEach((value) => {
      expect(isValidForEachAsName(value)).toBe(false);
    });
  });
});

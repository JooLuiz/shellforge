import { describe, expect, it } from "vitest";
import type { CustomActionUiConfig } from "../../../../shared/types";
import { sortCustomActionNames } from "./customActionOrder";

function uiEntry(favorite: boolean): CustomActionUiConfig {
  return { availableOnCLI: false, favorite, aliases: [] };
}

describe("sortCustomActionNames", () => {
  it("lists favorites first and keeps the input order within each group", () => {
    const customActions = {
      alpha: uiEntry(false),
      bravo: uiEntry(true),
      charlie: uiEntry(false),
      delta: uiEntry(true),
    };

    expect(
      sortCustomActionNames(["alpha", "bravo", "charlie", "delta"], customActions),
    ).toEqual(["bravo", "delta", "alpha", "charlie"]);
  });

  it("keeps the order when no action or every action is a favorite", () => {
    const names = ["alpha", "bravo"];

    expect(
      sortCustomActionNames(names, { alpha: uiEntry(false), bravo: uiEntry(false) }),
    ).toEqual(names);
    expect(
      sortCustomActionNames(names, { alpha: uiEntry(true), bravo: uiEntry(true) }),
    ).toEqual(names);
  });

  it("treats actions without a ui entry as not favorite", () => {
    expect(sortCustomActionNames(["alpha", "bravo"], { bravo: uiEntry(true) })).toEqual([
      "bravo",
      "alpha",
    ]);
  });

  it("returns a new array and leaves the input untouched", () => {
    const names = ["alpha", "bravo"];
    const sorted = sortCustomActionNames(names, { bravo: uiEntry(true) });

    expect(sorted).not.toBe(names);
    expect(names).toEqual(["alpha", "bravo"]);
  });

  it("returns an empty list for no actions", () => {
    expect(sortCustomActionNames([], {})).toEqual([]);
  });
});

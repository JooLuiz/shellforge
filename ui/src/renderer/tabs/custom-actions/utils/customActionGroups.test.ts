import { describe, expect, it } from "vitest";
import type { CustomActionUiConfig } from "../../../../shared/types";
import {
  compareGroupNames,
  groupCustomActionNames,
  listGroupNames,
  resolveGroupName,
} from "./customActionGroups";

function uiEntry(group?: string, favorite = false): CustomActionUiConfig {
  return { availableOnCLI: false, favorite, aliases: [], ...(group === undefined ? {} : { group }) };
}

describe("groupCustomActionNames", () => {
  it("orders groups alphabetically ignoring case, with ungrouped last", () => {
    const customActions = {
      a: uiEntry("beta"),
      b: uiEntry(),
      c: uiEntry("Alpha"),
      d: uiEntry("gamma"),
    };

    expect(groupCustomActionNames(["a", "b", "c", "d"], customActions)).toEqual([
      { groupName: "Alpha", actionNames: ["c"] },
      { groupName: "beta", actionNames: ["a"] },
      { groupName: "gamma", actionNames: ["d"] },
      { groupName: null, actionNames: ["b"] },
    ]);
  });

  it("lists favorites first inside a group and keeps the input order otherwise", () => {
    const customActions = {
      a: uiEntry("Ops"),
      b: uiEntry("Ops", true),
      c: uiEntry("Ops"),
    };

    expect(groupCustomActionNames(["a", "b", "c"], customActions)).toEqual([
      { groupName: "Ops", actionNames: ["b", "a", "c"] },
    ]);
  });

  it("puts blank groups and actions without a ui entry in ungrouped", () => {
    expect(groupCustomActionNames(["a", "b", "c"], { a: uiEntry("   "), b: uiEntry("") })).toEqual(
      [{ groupName: null, actionNames: ["a", "b", "c"] }],
    );
  });

  it("returns no groups for no actions", () => {
    expect(groupCustomActionNames([], { a: uiEntry("Ops") })).toEqual([]);
  });

  it("returns no ungrouped bucket when every action has a group", () => {
    const groups = groupCustomActionNames(["a"], { a: uiEntry(" Ops ") });

    expect(groups).toEqual([{ groupName: "Ops", actionNames: ["a"] }]);
  });
});

describe("listGroupNames", () => {
  it("returns distinct sorted names and ignores blank and missing groups", () => {
    expect(
      listGroupNames({
        a: uiEntry("zeta"),
        b: uiEntry("Alpha"),
        c: uiEntry("zeta"),
        d: uiEntry("  "),
        e: uiEntry(),
      }),
    ).toEqual(["Alpha", "zeta"]);
  });
});

describe("resolveGroupName", () => {
  it("reuses an existing spelling that matches ignoring case", () => {
    expect(resolveGroupName("  odp ", ["ODP"])).toBe("ODP");
  });

  it("returns an empty string for blank input", () => {
    expect(resolveGroupName("   ", ["ODP"])).toBe("");
  });

  it("returns a new trimmed name as typed", () => {
    expect(resolveGroupName(" New ", ["ODP"])).toBe("New");
  });
});

describe("compareGroupNames", () => {
  it("ignores case", () => {
    expect(compareGroupNames("a", "A")).toBe(0);
  });
});

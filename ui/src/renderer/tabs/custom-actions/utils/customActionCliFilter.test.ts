import { describe, expect, it } from "vitest";
import { ensureAppConfig } from "../../../../shared/defaults";
import { filterCustomActionNamesByCli } from "./customActionCliFilter";
import { sortCustomActionNames } from "./customActionOrder";
import { filterCustomActionNames } from "./customActionSearch";

describe("filterCustomActionNamesByCli", () => {
  const config = ensureAppConfig({
    actionRunner: {
      "alpha-cli": { steps: [] },
      "beta-local": { steps: [] },
      "gamma-cli": { steps: [] },
    },
    ui: {
      customActions: {
        "alpha-cli": { availableOnCLI: true, favorite: false, aliases: ["alpha"] },
        "beta-local": { availableOnCLI: false, favorite: false, aliases: ["beta"] },
        "gamma-cli": { availableOnCLI: true, favorite: true, aliases: ["gamma"] },
      },
    },
  });
  const actionNames = ["alpha-cli", "beta-local", "gamma-cli"];

  // Scenario: default chip selected.
  // Expected: every action is kept, in the same order.
  it("returns all actions for the all filter", () => {
    expect(filterCustomActionNamesByCli(actionNames, config.ui.customActions, "all")).toEqual(
      actionNames,
    );
  });

  // Scenario: "Available on CLI" chip selected.
  // Expected: only actions flagged availableOnCLI remain, in input order.
  it("keeps only CLI actions for the cli filter", () => {
    expect(filterCustomActionNamesByCli(actionNames, config.ui.customActions, "cli")).toEqual([
      "alpha-cli",
      "gamma-cli",
    ]);
  });

  // Scenario: "Not on CLI" chip selected.
  // Expected: only actions not flagged availableOnCLI remain.
  it("keeps only non-CLI actions for the not-cli filter", () => {
    expect(
      filterCustomActionNamesByCli(actionNames, config.ui.customActions, "not-cli"),
    ).toEqual(["beta-local"]);
  });

  // Scenario: an action exists in actionRunner without UI metadata.
  // Expected: it is treated as not available on the CLI.
  it("treats actions without UI config as not on CLI", () => {
    const names = ["orphan-action", "alpha-cli"];

    expect(filterCustomActionNamesByCli(names, config.ui.customActions, "not-cli")).toEqual([
      "orphan-action",
    ]);
    expect(filterCustomActionNamesByCli(names, config.ui.customActions, "cli")).toEqual([
      "alpha-cli",
    ]);
  });

  // Scenario: the tab pipeline runs CLI filter, then search, then favorite sort.
  // Expected: results satisfy both filters and favorites stay on top.
  it("composes with search and favorite ordering", () => {
    const cliNames = filterCustomActionNamesByCli(actionNames, config.ui.customActions, "cli");

    expect(sortCustomActionNames(cliNames, config.ui.customActions)).toEqual([
      "gamma-cli",
      "alpha-cli",
    ]);
    expect(filterCustomActionNames(cliNames, config, "alpha")).toEqual(["alpha-cli"]);
    expect(filterCustomActionNames(cliNames, config, "beta")).toEqual([]);
  });
});

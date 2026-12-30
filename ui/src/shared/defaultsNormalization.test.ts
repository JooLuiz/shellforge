import { describe, expect, it } from "vitest";
import { ensureAppConfig, normalizeUiConfig } from "./defaults";
import { PREDEFINED_COMMAND_KEYS } from "./predefinedCommandsRegistry";

describe("normalizeUiConfig", () => {
  it("falls back to the command key for blank or non-string aliases", () => {
    const [firstKey, secondKey] = PREDEFINED_COMMAND_KEYS;
    const ui = normalizeUiConfig({
      ui: {
        predefinedCommands: {
          [firstKey]: { enabled: true, alias: "   " },
          [secondKey]: { enabled: "yes", alias: 42 },
        },
      },
    });

    expect(ui.predefinedCommands[firstKey]).toEqual({ enabled: true, alias: firstKey });
    expect(ui.predefinedCommands[secondKey]).toEqual({ enabled: false, alias: secondKey });
  });

  it("trims aliases and drops non-string or duplicate custom aliases", () => {
    const ui = normalizeUiConfig({
      actionRunner: { deploy: { steps: [] } },
      ui: {
        customActions: {
          deploy: { availableOnCLI: true, favorite: false, aliases: [" dep ", 7, "dep", "  "] },
        },
      },
    });

    expect(ui.customActions.deploy).toEqual({ availableOnCLI: true, favorite: false, aliases: ["dep", "deploy"] });
  });

  it("uses the action name when aliases is not an array or ends up empty", () => {
    const ui = normalizeUiConfig({
      actionRunner: { a: {}, b: {} },
      ui: { customActions: { a: { aliases: "a1" }, b: { aliases: [1, null] } } },
    });

    expect(ui.customActions.a).toEqual({ availableOnCLI: false, favorite: false, aliases: ["a"] });
    expect(ui.customActions.b).toEqual({ availableOnCLI: false, favorite: false, aliases: ["b"] });
  });

  it("defaults custom action ui for missing or non-object entries", () => {
    const ui = normalizeUiConfig({
      actionRunner: { a: {}, b: {} },
      ui: { customActions: { b: "broken" } },
    });

    expect(ui.customActions).toEqual({
      a: { availableOnCLI: false, favorite: false, aliases: ["a"] },
      b: { availableOnCLI: false, favorite: false, aliases: ["b"] },
    });
  });

  it("keeps favorite: true and treats any other value as not favorite", () => {
    const ui = normalizeUiConfig({
      actionRunner: { a: {}, b: {}, c: {}, d: {} },
      ui: {
        customActions: {
          a: { favorite: true, aliases: ["a"] },
          b: { favorite: "yes", aliases: ["b"] },
          c: { favorite: 1, aliases: ["c"] },
          d: { aliases: ["d"] },
        },
      },
    });

    expect(ui.customActions.a.favorite).toBe(true);
    expect(ui.customActions.b.favorite).toBe(false);
    expect(ui.customActions.c.favorite).toBe(false);
    expect(ui.customActions.d.favorite).toBe(false);
  });

  it("keeps a trimmed non-empty group and drops blank or non-string groups", () => {
    const ui = normalizeUiConfig({
      actionRunner: { a: {}, b: {}, c: {}, d: {}, e: {}, f: {} },
      ui: {
        customActions: {
          a: { aliases: ["a"], group: "  ODP " },
          b: { aliases: ["b"], group: "" },
          c: { aliases: ["c"], group: "   " },
          d: { aliases: ["d"], group: 42 },
          e: { aliases: ["e"], group: null },
          f: { aliases: ["f"] },
        },
      },
    });

    expect(ui.customActions.a.group).toBe("ODP");
    ["b", "c", "d", "e", "f"].forEach((name) => {
      expect("group" in ui.customActions[name]).toBe(false);
    });
  });

  it("ignores non-object ui sections", () => {
    const ui = normalizeUiConfig({
      ui: "bad",
      actionRunner: "bad",
    });

    expect(ui.customActions).toEqual({});
    PREDEFINED_COMMAND_KEYS.forEach((key) => {
      expect(ui.predefinedCommands[key]).toEqual({ enabled: false, alias: key });
    });
  });
});

describe("ensureAppConfig", () => {
  it("replaces a non-object actionRunner with an empty object", () => {
    const config = ensureAppConfig({ actionRunner: null });

    expect(config.actionRunner).toEqual({});
    expect(config.ui.customActions).toEqual({});
  });
});

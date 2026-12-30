import { describe, expect, it } from "vitest";
import { ensureAppConfig } from "../../../../shared/defaults";
import type { AppConfig } from "../../../../shared/types";
import { applyRowMetadataPatch, removeActionFromConfig } from "./actionRowConfig";

function buildConfig(): AppConfig {
  return ensureAppConfig({
    actionRunner: { deploy: { steps: [] }, backup: { steps: [] } },
    ui: {
      customActions: {
        deploy: { availableOnCLI: true, favorite: false, aliases: ["dep", "deploy"] },
        backup: { availableOnCLI: false, favorite: true, aliases: ["backup"], group: "Ops" },
      },
    },
  });
}

describe("applyRowMetadataPatch", () => {
  it("changes only the patched fields of the patched action", () => {
    const config = buildConfig();
    const nextConfig = applyRowMetadataPatch(config, "deploy", { favorite: true });

    expect(nextConfig?.ui.customActions.deploy).toEqual({
      availableOnCLI: true,
      favorite: true,
      aliases: ["dep", "deploy"],
    });
    expect(nextConfig?.ui.customActions.backup).toBe(config.ui.customActions.backup);
    expect(config.ui.customActions.deploy.favorite).toBe(false);
  });

  it("moves a trimmed primary alias to the front without duplicates", () => {
    const nextConfig = applyRowMetadataPatch(buildConfig(), "deploy", {
      primaryAlias: "  deploy ",
    });

    expect(nextConfig?.ui.customActions.deploy.aliases).toEqual(["deploy", "dep"]);
  });

  it("uses the action name for a blank primary alias", () => {
    const nextConfig = applyRowMetadataPatch(buildConfig(), "backup", { primaryAlias: "   " });

    expect(nextConfig?.ui.customActions.backup.aliases).toEqual(["backup"]);
  });

  it("returns null for an action without a ui entry", () => {
    expect(applyRowMetadataPatch(buildConfig(), "missing", { favorite: true })).toBeNull();
  });

  it("sets a trimmed group", () => {
    const nextConfig = applyRowMetadataPatch(buildConfig(), "deploy", { group: "  Infra " });

    expect(nextConfig?.ui.customActions.deploy.group).toBe("Infra");
  });

  it.each([null, "", "  "])("removes the group key for %j", (group) => {
    const nextConfig = applyRowMetadataPatch(buildConfig(), "backup", { group });

    expect(nextConfig && "group" in nextConfig.ui.customActions.backup).toBe(false);
  });

  it("keeps the existing group when the patch leaves it undefined", () => {
    const config = buildConfig();

    expect(
      applyRowMetadataPatch(config, "backup", { group: undefined })?.ui.customActions.backup.group,
    ).toBe("Ops");
    expect(
      applyRowMetadataPatch(config, "backup", { favorite: false })?.ui.customActions.backup.group,
    ).toBe("Ops");
  });
});

describe("removeActionFromConfig", () => {
  it("drops the action and its ui entry, including its group, and keeps the others", () => {
    const config = buildConfig();
    const nextConfig = removeActionFromConfig(config, "backup");

    expect(nextConfig.actionRunner.backup).toBeUndefined();
    expect(nextConfig.ui.customActions.backup).toBeUndefined();
    expect(nextConfig.ui.customActions.deploy).toBe(config.ui.customActions.deploy);
    expect(config.actionRunner.backup).toBeDefined();
  });
});

/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ensureAppConfig } from "../../../../shared/defaults";
import type { AppConfig } from "../../../../shared/types";
import { useActionRows } from "./useActionRows";

function buildConfig(): AppConfig {
  return ensureAppConfig({
    actionRunner: {
      deploy: { steps: [] },
      backup: { steps: [] },
    },
    ui: {
      customActions: {
        deploy: { availableOnCLI: true, favorite: false, aliases: ["dep", "deploy"] },
        backup: { availableOnCLI: false, favorite: true, aliases: ["backup"] },
      },
    },
  });
}

function renderRows(config: AppConfig) {
  const onSave = vi.fn<(nextConfig: AppConfig) => Promise<void>>().mockResolvedValue();
  const hook = renderHook(() => useActionRows({ config, onSave }));
  return { onSave, hook };
}

function savedEntry(onSave: ReturnType<typeof renderRows>["onSave"], actionName: string) {
  const savedConfig = onSave.mock.calls[0]?.[0];
  return savedConfig?.ui.customActions[actionName];
}

describe("useActionRows favorites", () => {
  it("saves favorite: true and keeps CLI availability and aliases", async () => {
    const { onSave, hook } = renderRows(buildConfig());

    let didSave = false;
    await act(async () => {
      didSave = await hook.result.current.saveRowMetadata("deploy", { favorite: true });
    });

    expect(didSave).toBe(true);
    expect(savedEntry(onSave, "deploy")).toEqual({
      availableOnCLI: true,
      favorite: true,
      aliases: ["dep", "deploy"],
    });
  });

  it("keeps favorite when CLI availability changes", async () => {
    const { onSave, hook } = renderRows(buildConfig());

    await act(async () => {
      await hook.result.current.saveRowMetadata("backup", { availableOnCLI: true });
    });

    expect(savedEntry(onSave, "backup")).toEqual({
      availableOnCLI: true,
      favorite: true,
      aliases: ["backup"],
    });
  });

  it("keeps favorite when the primary alias changes", async () => {
    const { onSave, hook } = renderRows(buildConfig());

    await act(async () => {
      await hook.result.current.saveRowMetadata("backup", { primaryAlias: "bk" });
    });

    expect(savedEntry(onSave, "backup")).toEqual({
      availableOnCLI: false,
      favorite: true,
      aliases: ["bk", "backup"],
    });
  });

  it("removes the favorite flag together with the deleted action", async () => {
    const { onSave, hook } = renderRows(buildConfig());

    await act(async () => {
      await hook.result.current.deleteAction("backup");
    });

    const savedConfig = onSave.mock.calls[0]?.[0];
    expect(savedConfig?.ui.customActions.backup).toBeUndefined();
    expect(savedConfig?.actionRunner.backup).toBeUndefined();
  });
});

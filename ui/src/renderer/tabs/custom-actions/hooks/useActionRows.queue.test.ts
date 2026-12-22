/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ensureAppConfig } from "../../../../shared/defaults";
import type { AppConfig } from "../../../../shared/types";
import { useActionRows } from "./useActionRows";

interface PendingSave {
  config: AppConfig;
  resolve: () => void;
  reject: (error: Error) => void;
}

function buildConfig(): AppConfig {
  return ensureAppConfig({
    actionRunner: { alpha: { steps: [] }, bravo: { steps: [] } },
    ui: {
      customActions: {
        alpha: { availableOnCLI: false, favorite: false, aliases: ["alpha"] },
        bravo: { availableOnCLI: false, favorite: false, aliases: ["bravo"] },
      },
    },
  });
}

/** onSave whose writes finish only when the test resolves or rejects them. */
function renderRowsWithDeferredSaves(initialConfig: AppConfig = buildConfig()) {
  const pendingSaves: PendingSave[] = [];
  const onSave = vi.fn(
    (config: AppConfig) =>
      new Promise<void>((resolve, reject) => {
        pendingSaves.push({ config, resolve, reject });
      }),
  );
  const hook = renderHook(({ config }) => useActionRows({ config, onSave }), {
    initialProps: { config: initialConfig },
  });
  return { hook, onSave, pendingSaves };
}

describe("useActionRows queued saves", () => {
  it("applies a second row's save on top of the first one", async () => {
    const { hook, onSave, pendingSaves } = renderRowsWithDeferredSaves();

    let alphaSave: Promise<boolean> = Promise.resolve(false);
    let bravoSave: Promise<boolean> = Promise.resolve(false);
    await act(async () => {
      alphaSave = hook.result.current.saveRowMetadata("alpha", { favorite: true });
      bravoSave = hook.result.current.saveRowMetadata("bravo", { favorite: true });
    });
    expect(onSave).toHaveBeenCalledTimes(1);

    await act(async () => {
      pendingSaves[0].resolve();
    });
    expect(onSave).toHaveBeenCalledTimes(2);
    const secondConfig = pendingSaves[1].config;
    expect(secondConfig.ui.customActions.alpha.favorite).toBe(true);
    expect(secondConfig.ui.customActions.bravo.favorite).toBe(true);

    await act(async () => {
      pendingSaves[1].resolve();
    });
    await expect(alphaSave).resolves.toBe(true);
    await expect(bravoSave).resolves.toBe(true);
  });

  it("queues a second save on the same row instead of dropping it", async () => {
    const { hook, pendingSaves } = renderRowsWithDeferredSaves();

    let favoriteSave: Promise<boolean> = Promise.resolve(false);
    await act(async () => {
      void hook.result.current.saveRowMetadata("alpha", { primaryAlias: "al" });
      favoriteSave = hook.result.current.saveRowMetadata("alpha", { favorite: true });
    });
    await act(async () => {
      pendingSaves[0].resolve();
    });

    expect(pendingSaves[1].config.ui.customActions.alpha).toEqual({
      availableOnCLI: false,
      favorite: true,
      aliases: ["al", "alpha"],
    });
    await act(async () => {
      pendingSaves[1].resolve();
    });
    await expect(favoriteSave).resolves.toBe(true);
  });

  it("keeps the row pending until its last queued save finishes", async () => {
    const { hook, pendingSaves } = renderRowsWithDeferredSaves();

    await act(async () => {
      void hook.result.current.saveRowMetadata("alpha", { favorite: true });
      void hook.result.current.saveRowMetadata("alpha", { availableOnCLI: true });
    });
    expect(hook.result.current.rowPendingByActionName.alpha).toBe(true);

    await act(async () => {
      pendingSaves[0].resolve();
    });
    expect(hook.result.current.rowPendingByActionName.alpha).toBe(true);

    await act(async () => {
      pendingSaves[1].resolve();
    });
    expect(hook.result.current.rowPendingByActionName.alpha).toBeUndefined();
  });

  it("reports a failed save and builds the next save without its change", async () => {
    const { hook, pendingSaves } = renderRowsWithDeferredSaves();

    let alphaSave: Promise<boolean> = Promise.resolve(true);
    await act(async () => {
      alphaSave = hook.result.current.saveRowMetadata("alpha", { favorite: true });
      void hook.result.current.saveRowMetadata("bravo", { favorite: true });
    });
    await act(async () => {
      pendingSaves[0].reject(new Error("disk full"));
    });

    await expect(alphaSave).resolves.toBe(false);
    expect(hook.result.current.rowSaveErrorMessage).toBe("disk full");
    expect(pendingSaves[1].config.ui.customActions.alpha.favorite).toBe(false);
    expect(pendingSaves[1].config.ui.customActions.bravo.favorite).toBe(true);

    await act(async () => {
      pendingSaves[1].resolve();
    });
    expect(hook.result.current.rowSaveErrorMessage).toBe("disk full");

    await act(async () => {
      void hook.result.current.saveRowMetadata("alpha", { favorite: true });
    });
    expect(hook.result.current.rowSaveErrorMessage).toBeNull();
  });

  it("deletes after a pending save and skips saves queued for a deleted action", async () => {
    const { hook, onSave, pendingSaves } = renderRowsWithDeferredSaves();

    let deleteResult: Promise<boolean> = Promise.resolve(false);
    let lateSave: Promise<boolean> = Promise.resolve(true);
    await act(async () => {
      void hook.result.current.saveRowMetadata("alpha", { favorite: true });
      deleteResult = hook.result.current.deleteAction("alpha");
      lateSave = hook.result.current.saveRowMetadata("alpha", { availableOnCLI: true });
    });
    await act(async () => {
      pendingSaves[0].resolve();
    });
    expect(pendingSaves[1].config.ui.customActions.alpha).toBeUndefined();
    expect(pendingSaves[1].config.actionRunner.alpha).toBeUndefined();

    await act(async () => {
      pendingSaves[1].resolve();
    });
    await expect(deleteResult).resolves.toBe(true);
    await expect(lateSave).resolves.toBe(false);
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(hook.result.current.rowPendingByActionName.alpha).toBeUndefined();
  });

  it("builds on a config that changed outside the row saves", async () => {
    const { hook, pendingSaves } = renderRowsWithDeferredSaves();
    const outsideConfig = ensureAppConfig({
      actionRunner: { alpha: { steps: [] }, bravo: { steps: [] } },
      ui: {
        customActions: {
          alpha: { availableOnCLI: true, favorite: false, aliases: ["alpha"] },
          bravo: { availableOnCLI: false, favorite: false, aliases: ["bravo"] },
        },
      },
    });

    hook.rerender({ config: outsideConfig });
    await act(async () => {
      void hook.result.current.saveRowMetadata("bravo", { favorite: true });
    });

    expect(pendingSaves[0].config.ui.customActions.alpha.availableOnCLI).toBe(true);
    expect(pendingSaves[0].config.ui.customActions.bravo.favorite).toBe(true);
  });

  it("does not roll back to an older own write that renders late", async () => {
    const { hook, pendingSaves } = renderRowsWithDeferredSaves();

    await act(async () => {
      void hook.result.current.saveRowMetadata("alpha", { favorite: true });
      void hook.result.current.saveRowMetadata("bravo", { favorite: true });
    });
    await act(async () => {
      pendingSaves[0].resolve();
    });
    const firstWrite = pendingSaves[0].config;
    await act(async () => {
      pendingSaves[1].resolve();
    });

    hook.rerender({ config: firstWrite });
    await act(async () => {
      void hook.result.current.saveRowMetadata("alpha", { availableOnCLI: true });
    });

    expect(pendingSaves[2].config.ui.customActions.bravo.favorite).toBe(true);
    expect(pendingSaves[2].config.ui.customActions.alpha.availableOnCLI).toBe(true);
  });
});

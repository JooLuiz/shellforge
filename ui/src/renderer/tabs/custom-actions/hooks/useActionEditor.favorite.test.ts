/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ensureAppConfig } from "../../../../shared/defaults";
import type { AppConfig } from "../../../../shared/types";
import { useActionEditor } from "./useActionEditor";

function buildConfig(): AppConfig {
  return ensureAppConfig({
    actionRunner: {
      deploy: { steps: [{ action: "log", message: "deploying" }] },
    },
    ui: {
      customActions: {
        deploy: { availableOnCLI: true, favorite: true, aliases: ["deploy"], group: "Infra" },
      },
    },
  });
}

function renderEditor() {
  const onSave = vi.fn<(nextConfig: AppConfig) => Promise<void>>().mockResolvedValue();
  const config = buildConfig();
  const hook = renderHook(() => useActionEditor({ config, onSave }));
  return { onSave, hook };
}

describe("useActionEditor favorites", () => {
  it("keeps favorite when an edited action is saved", async () => {
    const { onSave, hook } = renderEditor();

    act(() => {
      hook.result.current.openEditEditor("deploy");
    });
    expect(hook.result.current.editorDraft?.customActionUi.favorite).toBe(true);

    await act(async () => {
      await hook.result.current.persistEditorDraft();
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].ui.customActions.deploy.favorite).toBe(true);
  });

  it("keeps favorite and group when the action is renamed", async () => {
    const { onSave, hook } = renderEditor();

    act(() => {
      hook.result.current.openEditEditor("deploy");
    });
    act(() => {
      hook.result.current.updateActionName("ship");
    });
    await act(async () => {
      await hook.result.current.persistEditorDraft();
    });

    expect(onSave).toHaveBeenCalledTimes(1);
    const savedCustomActions = onSave.mock.calls[0][0].ui.customActions;
    expect(savedCustomActions.deploy).toBeUndefined();
    expect(savedCustomActions.ship).toEqual({
      availableOnCLI: true,
      favorite: true,
      aliases: ["ship"],
      group: "Infra",
    });
  });

  it("creates new actions as not favorite and ungrouped", () => {
    const { hook } = renderEditor();

    act(() => {
      hook.result.current.openCreateEditor();
    });

    expect(hook.result.current.editorDraft?.customActionUi.favorite).toBe(false);
    expect(hook.result.current.editorDraft?.customActionUi.group).toBeUndefined();
  });
});

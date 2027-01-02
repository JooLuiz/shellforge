/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureAppConfig } from "../../shared/defaults";
import type { AppConfig } from "../../shared/types";
import { AppCommandBridgeProvider } from "../context/AppCommandBridge";
import { I18nProvider } from "../i18n";
import { CustomActionsTab } from "./CustomActionsTab";

vi.mock("./custom-actions/components/ActionEditorModal", () => ({
  ActionEditorModal: () => <div data-testid="action-editor-modal" />,
}));

function buildConfig(): AppConfig {
  return ensureAppConfig({
    actionRunner: { deploy: { steps: [] } },
    ui: {
      customActions: {
        deploy: { availableOnCLI: true, favorite: false, aliases: ["dep"] },
      },
    },
  });
}

describe("CustomActionsTab on Linux", () => {
  const originalApi = window.api;

  beforeEach(() => {
    localStorage.clear();
    window.api = {
      platform: "linux",
      customActions: { onOutput: () => () => undefined },
    } as unknown as typeof window.api;
  });

  afterEach(() => {
    cleanup();
    window.api = originalApi;
  });

  // Scenario: on Linux the CLI controls are hidden and the user changes a row's group.
  // Expected: the saved config keeps the stored CLI availability, alias and predefined commands.
  it("keeps the hidden CLI and predefined command values when a row is saved", async () => {
    const initialConfig = buildConfig();
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <I18nProvider>
        <AppCommandBridgeProvider>
          <CustomActionsTab
            config={initialConfig}
            onSave={onSave}
            searchQuery=""
            cliFilter="all"
            onCliFilterChange={() => undefined}
          />
        </AppCommandBridgeProvider>
      </I18nProvider>,
    );

    expect(screen.queryByLabelText("Toggle CLI availability for deploy")).toBeNull();
    const groupInput = screen.getByLabelText("Group deploy");
    fireEvent.change(groupInput, { target: { value: "Infra" } });
    fireEvent.blur(groupInput);

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const savedConfig = onSave.mock.calls[0][0] as AppConfig;
    expect(savedConfig.ui.customActions.deploy.group).toBe("Infra");
    expect(savedConfig.ui.customActions.deploy.availableOnCLI).toBe(true);
    expect(savedConfig.ui.customActions.deploy.aliases).toEqual(["dep"]);
    expect(savedConfig.ui.predefinedCommands).toEqual(initialConfig.ui.predefinedCommands);
  });
});

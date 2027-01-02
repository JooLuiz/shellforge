/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureAppConfig } from "../../shared/defaults";
import type { AppConfig } from "../../shared/types";
import { AppCommandBridgeProvider } from "../context/AppCommandBridge";
import { I18nProvider } from "../i18n";
import { COLLAPSED_GROUPS_STORAGE_KEY } from "./custom-actions/hooks/useCollapsedActionGroups";
import { CustomActionsTab } from "./CustomActionsTab";

vi.mock("./custom-actions/components/ActionEditorModal", () => ({
  ActionEditorModal: () => <div data-testid="action-editor-modal" />,
}));

function buildConfig(groups: Record<string, string | undefined>): AppConfig {
  const actionNames = Object.keys(groups);
  return ensureAppConfig({
    actionRunner: Object.fromEntries(actionNames.map((name) => [name, { steps: [] }])),
    ui: {
      customActions: Object.fromEntries(
        actionNames.map((name) => [
          name,
          {
            availableOnCLI: false,
            favorite: false,
            aliases: [name],
            ...(groups[name] ? { group: groups[name] } : {}),
          },
        ]),
      ),
    },
  });
}

/** Feeds saved configs back as props, like the app does, so a moved row re-renders in its new group. */
function StatefulTab({
  initialConfig,
  onSave,
}: {
  initialConfig: AppConfig;
  onSave: (nextConfig: AppConfig) => Promise<void>;
}): JSX.Element {
  const [config, setConfig] = useState(initialConfig);
  const saveConfig = async (nextConfig: AppConfig): Promise<void> => {
    await onSave(nextConfig);
    setConfig(nextConfig);
  };
  return (
    <CustomActionsTab
      config={config}
      onSave={saveConfig}
      searchQuery=""
      cliFilter="all"
      onCliFilterChange={() => undefined}
    />
  );
}

function renderTab(initialConfig: AppConfig, onSave = vi.fn().mockResolvedValue(undefined)) {
  render(
    <I18nProvider>
      <AppCommandBridgeProvider>
        <StatefulTab initialConfig={initialConfig} onSave={onSave} />
      </AppCommandBridgeProvider>
    </I18nProvider>,
  );
  return { onSave };
}

function groupHeader(name: string): HTMLElement {
  const header = Array.from(
    document.querySelectorAll<HTMLElement>(".action-group-header"),
  ).find((element) => element.querySelector(".action-group-name")?.textContent === name);
  if (!header) {
    throw new Error(`No group header named ${name}`);
  }
  return header;
}

function isRowHidden(actionName: string): boolean {
  return Boolean(screen.getByLabelText(`Group ${actionName}`).closest("[hidden]"));
}

function editGroupField(actionName: string, value: string): void {
  const input = screen.getByLabelText(`Group ${actionName}`);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

describe("CustomActionsTab row group save", () => {
  const originalApi = window.api;

  beforeEach(() => {
    localStorage.clear();
    window.api = {
      customActions: { onOutput: () => () => undefined },
    } as unknown as typeof window.api;
  });

  afterEach(() => {
    cleanup();
    window.api = originalApi;
  });

  // Scenario: user moves an ungrouped row into the collapsed "Infra" group.
  // Expected: the save uses the existing spelling and "Infra" expands to show the row.
  it("expands the collapsed target group after a row moves into it", async () => {
    localStorage.setItem(COLLAPSED_GROUPS_STORAGE_KEY, JSON.stringify(["Infra"]));
    const { onSave } = renderTab(buildConfig({ deploy: "Infra", notes: undefined }));
    expect(groupHeader("Infra").getAttribute("aria-expanded")).toBe("false");

    editGroupField("notes", "infra");

    await waitFor(() => expect(groupHeader("Infra").getAttribute("aria-expanded")).toBe("true"));
    const savedConfig = onSave.mock.calls[0][0] as AppConfig;
    expect(savedConfig.ui.customActions.notes.group).toBe("Infra");
    expect(isRowHidden("notes")).toBe(false);
  });

  // Scenario: user clears a row's group while "Ungrouped" is collapsed.
  // Expected: "Ungrouped" expands to show the row.
  it("expands the collapsed Ungrouped section after a row's group is cleared", async () => {
    localStorage.setItem(COLLAPSED_GROUPS_STORAGE_KEY, JSON.stringify([""]));
    renderTab(buildConfig({ deploy: "Infra", docs: "Infra", notes: undefined }));
    expect(groupHeader("Ungrouped").getAttribute("aria-expanded")).toBe("false");

    editGroupField("deploy", "");

    await waitFor(() =>
      expect(groupHeader("Ungrouped").getAttribute("aria-expanded")).toBe("true"),
    );
    expect(isRowHidden("deploy")).toBe(false);
  });

  // Scenario: the row group save fails.
  // Expected: the collapsed state of the target group does not change.
  it("keeps the target group collapsed when the save fails", async () => {
    localStorage.setItem(COLLAPSED_GROUPS_STORAGE_KEY, JSON.stringify(["Infra"]));
    const onSave = vi.fn().mockRejectedValue(new Error("disk full"));
    renderTab(buildConfig({ deploy: "Infra", notes: undefined }), onSave);

    editGroupField("notes", "Infra");

    await waitFor(() => expect(screen.getByText("disk full")).toBeTruthy());
    expect(groupHeader("Infra").getAttribute("aria-expanded")).toBe("false");
    expect(JSON.parse(localStorage.getItem(COLLAPSED_GROUPS_STORAGE_KEY) ?? "null")).toEqual([
      "Infra",
    ]);
  });
});

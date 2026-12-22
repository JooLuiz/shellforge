/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureAppConfig } from "../../shared/defaults";
import type { AppConfig } from "../../shared/types";
import { AppCommandBridgeProvider, useAppCommandBridge } from "../context/AppCommandBridge";
import { I18nProvider } from "../i18n";
import type { CustomActionCliFilter } from "./custom-actions/utils/customActionCliFilter";
import { CustomActionsTab } from "./CustomActionsTab";

vi.mock("./custom-actions/components/ActionEditorModal", () => ({
  ActionEditorModal: () => <div data-testid="action-editor-modal" />,
}));

function CreateRequestButton(): JSX.Element {
  const { requestCustomActionCreate } = useAppCommandBridge();
  return (
    <button type="button" onClick={requestCustomActionCreate}>
      request-create
    </button>
  );
}

function buildConfig(actionNames: string[]): AppConfig {
  return ensureAppConfig({
    actionRunner: Object.fromEntries(actionNames.map((name) => [name, { steps: [] }])),
    ui: {
      customActions: Object.fromEntries(
        actionNames.map((name) => [name, { availableOnCLI: false, favorite: false, aliases: [name] }]),
      ),
    },
  });
}

function renderTab(config: AppConfig, cliFilter: CustomActionCliFilter) {
  const onCliFilterChange = vi.fn();
  render(
    <I18nProvider>
      <AppCommandBridgeProvider>
        <CreateRequestButton />
        <CustomActionsTab
          config={config}
          onSave={vi.fn().mockResolvedValue(undefined)}
          searchQuery=""
          cliFilter={cliFilter}
          onCliFilterChange={onCliFilterChange}
        />
      </AppCommandBridgeProvider>
    </I18nProvider>,
  );
  return { onCliFilterChange };
}

describe("CustomActionsTab", () => {
  const originalApi = window.api;

  beforeEach(() => {
    window.api = {
      customActions: { onOutput: () => () => undefined },
    } as unknown as typeof window.api;
  });

  afterEach(() => {
    cleanup();
    window.api = originalApi;
  });

  // Scenario: user creates an action while the "Available on CLI" chip is active.
  // Expected: the filter resets to "all" so the new (non-CLI) action stays visible.
  it("resets the CLI filter when the create editor opens", () => {
    const { onCliFilterChange } = renderTab(buildConfig(["deploy"]), "cli");

    fireEvent.click(screen.getByRole("button", { name: "request-create" }));

    expect(onCliFilterChange).toHaveBeenCalledWith("all");
    expect(screen.getByTestId("action-editor-modal")).toBeTruthy();
  });

  // Scenario: no custom actions are configured.
  // Expected: the banner says there are none instead of blaming search or filter.
  it("shows the no-actions message when nothing is configured", () => {
    renderTab(buildConfig([]), "all");

    expect(
      screen.getByText('No custom actions yet. Use "New Action" to create one.'),
    ).toBeTruthy();
    expect(screen.queryByText("No custom actions match the current search or filter.")).toBeNull();
  });

  // Scenario: actions exist but none match the active CLI filter.
  // Expected: the banner points at the search or filter.
  it("shows the no-match message when the filter hides every action", () => {
    renderTab(buildConfig(["deploy"]), "cli");

    expect(screen.getByText("No custom actions match the current search or filter.")).toBeTruthy();
    expect(screen.queryByText(/No custom actions yet/)).toBeNull();
  });
});

/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureAppConfig } from "../../shared/defaults";
import type { AppConfig } from "../../shared/types";
import { AppCommandBridgeProvider, useAppCommandBridge } from "../context/AppCommandBridge";
import { I18nProvider } from "../i18n";
import { COLLAPSED_GROUPS_STORAGE_KEY } from "./custom-actions/hooks/useCollapsedActionGroups";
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

function buildConfig(
  actionNames: string[],
  groups: Record<string, string> = {},
  cliActionNames: string[] = [],
): AppConfig {
  return ensureAppConfig({
    actionRunner: Object.fromEntries(actionNames.map((name) => [name, { steps: [] }])),
    ui: {
      customActions: Object.fromEntries(
        actionNames.map((name) => [
          name,
          {
            availableOnCLI: cliActionNames.includes(name),
            favorite: false,
            aliases: [name],
            ...(groups[name] ? { group: groups[name] } : {}),
          },
        ]),
      ),
    },
  });
}

function renderTab(config: AppConfig, cliFilter: CustomActionCliFilter, searchQuery = "") {
  const onCliFilterChange = vi.fn();
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(
    <I18nProvider>
      <AppCommandBridgeProvider>
        <CreateRequestButton />
        <CustomActionsTab
          config={config}
          onSave={onSave}
          searchQuery={searchQuery}
          cliFilter={cliFilter}
          onCliFilterChange={onCliFilterChange}
        />
      </AppCommandBridgeProvider>
    </I18nProvider>,
  );
  return { onCliFilterChange, onSave };
}

function groupHeaders(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(".action-group-header"));
}

function groupHeader(name: string): HTMLElement {
  const header = groupHeaders().find(
    (element) => element.querySelector(".action-group-name")?.textContent === name,
  );
  if (!header) {
    throw new Error(`No group header named ${name}`);
  }
  return header;
}

function storedCollapsedGroups(): unknown {
  return JSON.parse(localStorage.getItem(COLLAPSED_GROUPS_STORAGE_KEY) ?? "null");
}

describe("CustomActionsTab", () => {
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

  // Scenario: no action has a group.
  // Expected: the list stays flat, with no group headers.
  it("renders a flat list without headers when no action has a group", () => {
    renderTab(buildConfig(["deploy", "backup"]), "all");

    expect(screen.getByText("deploy")).toBeTruthy();
    expect(screen.getByText("backup")).toBeTruthy();
    expect(groupHeaders()).toEqual([]);
    expect(screen.queryByText("Ungrouped")).toBeNull();
  });

  // Scenario: some actions have groups.
  // Expected: one section per group, alphabetical ignoring case, Ungrouped last.
  it("renders group sections in alphabetical order with Ungrouped last", () => {
    renderTab(buildConfig(["a", "b", "c"], { b: "zeta", a: "Alpha" }), "all");

    expect(
      groupHeaders().map((header) => header.querySelector(".action-group-name")?.textContent),
    ).toEqual(["Alpha", "zeta", "Ungrouped"]);
    expect(groupHeaders().every((header) => header.getAttribute("aria-expanded") === "true")).toBe(
      true,
    );
  });

  // Scenario: user collapses a group.
  // Expected: the state goes to localStorage only; config.json is not written.
  it("stores a collapsed group locally without saving the config", () => {
    const { onSave } = renderTab(buildConfig(["a", "c"], { a: "Alpha" }), "all");

    fireEvent.click(groupHeader("Alpha"));

    expect(groupHeader("Alpha").getAttribute("aria-expanded")).toBe("false");
    expect(storedCollapsedGroups()).toEqual(["Alpha"]);
    expect(onSave).not.toHaveBeenCalled();
  });

  // Scenario: a search is active while a group is collapsed.
  // Expected: the group shows expanded and the saved state does not change.
  it("shows collapsed groups expanded while searching", () => {
    localStorage.setItem(COLLAPSED_GROUPS_STORAGE_KEY, JSON.stringify(["Alpha"]));
    renderTab(buildConfig(["alpha-job", "other"], { "alpha-job": "Alpha" }), "all", "alpha");

    expect(groupHeader("Alpha").getAttribute("aria-expanded")).toBe("true");
    expect(groupHeaders()).toHaveLength(1);
    expect(storedCollapsedGroups()).toEqual(["Alpha"]);
  });

  // Scenario: the CLI filter hides every action of a group.
  // Expected: that group's header is hidden too.
  it("hides groups without visible actions", () => {
    renderTab(
      buildConfig(["deploy", "docs"], { deploy: "Infra", docs: "Docs" }, ["deploy"]),
      "cli",
    );

    expect(groupHeaders().map((header) => header.textContent)).toEqual([
      expect.stringContaining("Infra"),
    ]);
  });

  // Scenario: user creates an action while Ungrouped is collapsed.
  // Expected: Ungrouped expands so the new row is visible.
  it("expands Ungrouped when the create editor opens", () => {
    localStorage.setItem(COLLAPSED_GROUPS_STORAGE_KEY, JSON.stringify(["", "Infra"]));
    renderTab(buildConfig(["deploy", "notes"], { deploy: "Infra" }), "all");
    expect(groupHeader("Ungrouped").getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(screen.getByRole("button", { name: "request-create" }));

    expect(groupHeader("Ungrouped").getAttribute("aria-expanded")).toBe("true");
    expect(storedCollapsedGroups()).toEqual(["Infra"]);
  });

  // Scenario: user types a group in a row and leaves the field.
  // Expected: the config is saved with the trimmed group on that action.
  it("saves the group typed in a row", async () => {
    const { onSave } = renderTab(buildConfig(["deploy"]), "all");
    const input = screen.getByLabelText("Group deploy");

    fireEvent.change(input, { target: { value: " Infra " } });
    fireEvent.blur(input);

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const savedConfig = onSave.mock.calls[0][0] as AppConfig;
    expect(savedConfig.ui.customActions.deploy.group).toBe("Infra");
  });
});

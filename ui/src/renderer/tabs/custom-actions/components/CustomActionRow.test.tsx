/**
 * @vitest-environment happy-dom
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../../i18n";
import { CustomActionRow } from "./CustomActionRow";

function renderRow(): void {
  render(
    <I18nProvider>
      <CustomActionRow
        actionName="deploy"
        aliasDraftValue={undefined}
        customActionUi={{ availableOnCLI: true, favorite: false, aliases: ["dep"] }}
        groupNames={[]}
        isRowPending={false}
        onEditAction={vi.fn()}
        onRequestDeleteAction={vi.fn()}
        onRunAction={vi.fn()}
        onSaveGroup={vi.fn().mockResolvedValue(true)}
        saveRowMetadata={vi.fn().mockResolvedValue(true)}
        setAliasDraftForAction={vi.fn()}
      />
    </I18nProvider>,
  );
}

describe("CustomActionRow CLI controls", () => {
  const originalApi = window.api;

  afterEach(() => {
    cleanup();
    window.api = originalApi;
  });

  it("shows the CLI toggle and alias on win32", () => {
    window.api = { platform: "win32" } as unknown as typeof window.api;
    renderRow();

    expect(screen.getByLabelText("Toggle CLI availability for deploy")).toBeTruthy();
    expect(screen.getByText("Command alias")).toBeTruthy();
    expect(screen.getByText("Run Now")).toBeTruthy();
  });

  it("hides the CLI toggle and alias on Linux but keeps Run Now and the group", () => {
    window.api = { platform: "linux" } as unknown as typeof window.api;
    renderRow();

    expect(screen.queryByLabelText("Toggle CLI availability for deploy")).toBeNull();
    expect(screen.queryByText("Command alias")).toBeNull();
    expect(screen.getByText("Run Now")).toBeTruthy();
    expect(screen.getByLabelText("Group deploy")).toBeTruthy();
    expect(screen.getByText("Edit")).toBeTruthy();
    expect(screen.getByText("Delete")).toBeTruthy();
  });
});

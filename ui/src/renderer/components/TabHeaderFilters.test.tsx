/**
 * @vitest-environment happy-dom
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { I18nProvider } from "../i18n";
import { TabHeaderFilters } from "./TabHeaderFilters";

function renderCustomFilters(): ReturnType<typeof render> {
  return render(
    <I18nProvider>
      <TabHeaderFilters
        activeTab="custom"
        predefinedCategoryFilter="all"
        onPredefinedCategoryFilterChange={() => undefined}
        customActionCliFilter="all"
        onCustomActionCliFilterChange={() => undefined}
      />
    </I18nProvider>,
  );
}

describe("TabHeaderFilters", () => {
  const originalApi = window.api;

  afterEach(() => {
    cleanup();
    window.api = originalApi;
  });

  it("shows the CLI filter chips for Custom Actions on win32", () => {
    window.api = { platform: "win32" } as unknown as typeof window.api;
    renderCustomFilters();

    expect(screen.getByRole("toolbar")).toBeTruthy();
    expect(screen.getAllByRole("button").length).toBe(3);
  });

  it("hides the CLI filter chips on Linux", () => {
    window.api = { platform: "linux" } as unknown as typeof window.api;
    const { container } = renderCustomFilters();

    expect(screen.queryByRole("toolbar")).toBeNull();
    expect(container.innerHTML).toBe("");
  });
});

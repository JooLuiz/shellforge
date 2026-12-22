/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../../i18n";
import type { CustomActionCliFilter } from "../utils/customActionCliFilter";
import { CustomActionFilters } from "./CustomActionFilters";

function renderFilters(activeFilter: CustomActionCliFilter) {
  const onFilterChange = vi.fn();
  render(
    <I18nProvider>
      <CustomActionFilters activeFilter={activeFilter} onFilterChange={onFilterChange} />
    </I18nProvider>,
  );
  return { onFilterChange };
}

describe("CustomActionFilters", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders the three chips inside a labelled toolbar", () => {
    renderFilters("all");

    expect(screen.getByRole("toolbar").getAttribute("aria-label")).toBe(
      "Custom action filters",
    );
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "All",
      "Available on CLI",
      "Not on CLI",
    ]);
  });

  it("marks only the active chip", () => {
    renderFilters("cli");

    const activeChip = screen.getByRole("button", { name: "Available on CLI" });
    const inactiveChip = screen.getByRole("button", { name: "All" });
    expect(activeChip.className).toBe("filter-chip active");
    expect(activeChip.getAttribute("aria-pressed")).toBe("true");
    expect(inactiveChip.className).toBe("filter-chip");
    expect(inactiveChip.getAttribute("aria-pressed")).toBe("false");
  });

  it("reports the chosen filter id on click", () => {
    const { onFilterChange } = renderFilters("all");

    fireEvent.click(screen.getByRole("button", { name: "Not on CLI" }));

    expect(onFilterChange).toHaveBeenCalledWith("not-cli");
  });
});

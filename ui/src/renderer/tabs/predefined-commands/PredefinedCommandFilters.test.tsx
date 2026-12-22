/**
 * @vitest-environment happy-dom
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../i18n";
import { PredefinedCommandFilters } from "./PredefinedCommandFilters";

describe("PredefinedCommandFilters", () => {
  afterEach(() => {
    cleanup();
  });

  it("labels the toolbar from the translation dictionary", () => {
    render(
      <I18nProvider>
        <PredefinedCommandFilters activeCategory="all" onCategoryChange={vi.fn()} />
      </I18nProvider>,
    );

    expect(screen.getByRole("toolbar").getAttribute("aria-label")).toBe(
      "Predefined command filters",
    );
  });
});

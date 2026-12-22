/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../../i18n";
import { FavoriteToggle } from "./FavoriteToggle";

function renderToggle(props: { isFavorite: boolean; disabled?: boolean }) {
  const onToggle = vi.fn();
  render(
    <I18nProvider>
      <FavoriteToggle
        isFavorite={props.isFavorite}
        disabled={props.disabled ?? false}
        onToggle={onToggle}
      />
    </I18nProvider>,
  );
  return { onToggle, button: screen.getByRole("button") };
}

describe("FavoriteToggle", () => {
  afterEach(() => {
    cleanup();
  });

  it("offers to add a non-favorite action", () => {
    const { button } = renderToggle({ isFavorite: false });

    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(button.getAttribute("aria-label")).toBe("Add to favorites");
    expect(button.className).toBe("favorite-toggle");
  });

  it("offers to remove a favorite action", () => {
    const { button } = renderToggle({ isFavorite: true });

    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.getAttribute("aria-label")).toBe("Remove from favorites");
    expect(button.className).toContain("favorite-toggle--active");
  });

  it("calls onToggle when clicked", () => {
    const { button, onToggle } = renderToggle({ isFavorite: false });

    fireEvent.click(button);

    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("does not call onToggle while disabled", () => {
    const { button, onToggle } = renderToggle({ isFavorite: true, disabled: true });

    fireEvent.click(button);

    expect(button.hasAttribute("disabled")).toBe(true);
    expect(onToggle).not.toHaveBeenCalled();
  });
});

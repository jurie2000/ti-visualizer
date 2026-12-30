import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContextMenu, type MenuEntry } from "./ContextMenu";

const entry = (id: string, disabledReason?: string) => ({
  id,
  label: id,
  ...(disabledReason && { disabledReason }),
  onSelect: vi.fn(),
});

const open = (entries: MenuEntry[], x = 0, y = 0) =>
  render(
    <ContextMenu
      x={x}
      y={y}
      title="Gerät"
      entries={entries}
      onClose={vi.fn()}
    />,
  );

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ContextMenu", () => {
  it("gesperrter Eintrag: aria-disabled, ohne Wirkung", async () => {
    const gesperrt = entry("A1", "Gesperrt.");
    open([gesperrt]);
    const item = screen.getByRole("menuitem", { name: /A1/ });
    expect(item).toHaveAttribute("aria-disabled", "true");
    expect(item).toHaveTextContent("Gesperrt.");
    await userEvent.click(item);
    expect(gesperrt.onSelect).not.toHaveBeenCalled();
  });

  it("hält das Menü im Fenster", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(300);
    open([entry("A1")], 5000, 5000);
    const menu = screen.getByRole("menu");
    expect(menu.style.left).toBe(`${String(window.innerWidth - 400)}px`);
    expect(menu.style.top).toBe(`${String(window.innerHeight - 300)}px`);
  });
});

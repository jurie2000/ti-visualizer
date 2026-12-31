import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Dialog } from "./Dialog";
import { Select } from "./Select";

const onChange = vi.fn();
const onClose = vi.fn();
const box = () => screen.getByRole("combobox");
const active = () =>
  document.getElementById(box().getAttribute("aria-activedescendant") ?? "")
    ?.textContent;

beforeEach(() => {
  onChange.mockReset();
  onClose.mockReset();
  render(
    <Dialog open title="Dialog" onClose={onClose}>
      <Select
        id="wahl"
        value="b"
        options={["a", "b", "c"].map((v) => ({
          value: v,
          label: v.toUpperCase(),
        }))}
        onChange={onChange}
      />
      <button type="button">Danach</button>
    </Dialog>,
  );
  box().focus();
});

describe("Select mit der Tastatur", () => {
  it("Pfeil hoch öffnet bei der gewählten Option, geht zurück und hält am Anfang an", async () => {
    const user = userEvent.setup();
    await user.keyboard("{ArrowUp}");
    expect(active()).toBe("B");
    await user.keyboard("{ArrowUp}");
    expect(active()).toBe("A");
    await user.keyboard("{ArrowUp}{Enter}");
    expect(onChange.mock.calls).toEqual([["a"]]);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("Pos1 springt vom Ende zur ersten Option", async () => {
    const user = userEvent.setup();
    await user.keyboard("{Enter}{End}");
    expect(active()).toBe("C");
    await user.keyboard("{Home}");
    expect(active()).toBe("A");
  });

  it("Esc schließt nur die Liste, erst das zweite Esc den Dialog", async () => {
    const user = userEvent.setup();
    await user.keyboard("{Enter}{ArrowDown}{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("Tab schließt die Liste ohne Wahl und geht weiter", async () => {
    const user = userEvent.setup();
    await user.keyboard("{Enter}{ArrowDown}{Tab}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Danach" })).toHaveFocus();
  });
});

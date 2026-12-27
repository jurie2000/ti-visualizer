import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { ShortcutsDialog } from "./ShortcutsDialog";

function Ui() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ShortcutsDialog open={open} onChange={setOpen} />
      <input aria-label="Feld" />
    </>
  );
}
const ui = () => render(<Ui />);

describe("Tastaturkürzel (FR-22, D10, T-702)", () => {
  it("FR-22 ? zeigt die Kürzel aus T-508, Esc schließt", async () => {
    const user = userEvent.setup();
    ui();
    await user.keyboard("?");
    const dialog = screen.getByRole("dialog", { name: "Tastaturkürzel" });
    for (const was of ["Gerät kopieren", "Kopie einfügen"])
      expect(dialog).toHaveTextContent(was);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Tastaturkürzel" })).toBeNull();
  });

  it("FR-22 ? öffnet die Übersicht, im Eingabefeld bleibt es ein Zeichen", async () => {
    const user = userEvent.setup();
    ui();
    await user.click(screen.getByLabelText("Feld"));
    await user.keyboard("?");
    expect(screen.getByLabelText("Feld")).toHaveValue("?");
    expect(screen.queryByRole("dialog", { name: "Tastaturkürzel" })).toBeNull();
    await user.click(document.body);
    await user.keyboard("?");
    expect(
      screen.getByRole("dialog", { name: "Tastaturkürzel" }),
    ).toBeInTheDocument();
  });
});

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCatalog } from "../store";
import { PresetLibrary } from "./PresetLibrary";

const total = () => useCatalog.getState().catalog.presets.length;

describe("PresetLibrary (#378)", () => {
  it("zeigt Marken, Trefferzahl und filtert nach Suche, Zugang und TI-Stufe", async () => {
    const user = userEvent.setup();
    render(<PresetLibrary />);
    const n = total();
    expect(screen.getByRole("status")).toHaveTextContent(
      `${String(n)} von ${String(n)} Presets`,
    );
    const praxis = screen.getByRole("button", { name: /^Arztpraxis Dr/ });
    expect(within(praxis).getByText("TI 1.0")).toBeInTheDocument();
    expect(within(praxis).getByText("Konnektor")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Konnektor" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "Konnektor" }));
    await user.click(screen.getByRole("button", { name: "TI 2.0" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    await user.click(screen.getByRole("button", { name: "TI-Gateway" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(4);

    await user.click(screen.getByRole("button", { name: "TI 2.0" }));
    await user.click(screen.getByRole("button", { name: "TI-Gateway" }));
    await user.type(screen.getByRole("searchbox"), "hebamme");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("status")).toHaveTextContent(
      `2 von ${String(n)} Presets`,
    );
  });

  it("filtert nach Einrichtungsart, ein Preset mit zwei Arten steht unter beiden (#382)", async () => {
    const user = userEvent.setup();
    render(<PresetLibrary />);
    expect(screen.queryByRole("button", { name: "Zahnarztpraxis" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Pflege" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Pflege" }));
    await user.click(
      screen.getByRole("button", { name: "Geburtshilfe (Hebamme)" }),
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: /^KIM: Hebamme/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "TI 1.0" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("nennt den Grund, wenn nichts passt", async () => {
    const user = userEvent.setup();
    render(<PresetLibrary />);
    await user.type(screen.getByRole("searchbox"), "xyz");
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByRole("status")).toHaveTextContent("Kein Preset passt");
  });
});

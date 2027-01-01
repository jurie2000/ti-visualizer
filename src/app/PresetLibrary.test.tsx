import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCatalog, useSettings, useTopology } from "../store";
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
    expect(screen.getAllByRole("listitem")).toHaveLength(4);

    await user.click(screen.getByRole("button", { name: "Konnektor" }));
    await user.click(screen.getByRole("button", { name: "TI 2.0" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    await user.click(screen.getByRole("button", { name: "TI-Gateway" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: "TI 2.0" }));
    await user.click(screen.getByRole("button", { name: "TI-Gateway" }));
    await user.type(screen.getByRole("searchbox"), "hebamme");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent(
      `1 von ${String(n)} Presets`,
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
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: /^KIM: Hebamme/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "TI 1.0" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("ordnet nach Art und Szenario, eine leere Gruppe entfällt (#649)", async () => {
    const user = userEvent.setup();
    render(<PresetLibrary />);
    const names = (group: string) =>
      within(screen.getByRole("region", { name: group }))
        .getAllByRole("button")
        .map((b) => b.querySelector(".tiv-preset__title")?.textContent);
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent),
    ).toEqual([
      "Praxis",
      "Apotheke",
      "Pflege",
      "Krankenhaus",
      "Klinikum",
      "Szenarien",
    ]);
    expect(names("Praxis")).toContain("Arztpraxis mit TIaaS");
    expect(names("Szenarien")).toEqual([
      "KIM: Hebamme und Krankenhaus",
      "Zwei Kliniken im Austausch",
      "Onkologische Praxis und Apotheke",
    ]);
    await user.type(screen.getByRole("searchbox"), "Klinikum St");
    expect(screen.queryByRole("region", { name: "Praxis" })).toBeNull();
  });

  it("zeigt den Modus je Preset und filtert danach", async () => {
    const user = userEvent.setup();
    render(<PresetLibrary />);
    const card = (name: RegExp) => within(screen.getByRole("button", { name }));
    expect(card(/^Arztpraxis Dr/).getByText("Einfach")).toBeInTheDocument();
    expect(card(/^Klinikum St/).getByText("Erweitert")).toBeInTheDocument();
    const count = (mode: "simple" | "advanced") =>
      useCatalog.getState().catalog.presets.filter((p) => p.mode === mode)
        .length;
    await user.click(screen.getByRole("button", { name: "Erweitert" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(count("advanced"));
    await user.click(screen.getByRole("button", { name: "Einfach" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(count("simple"));
  });

  it("ein Preset öffnet in seinem Modus (#405)", async () => {
    const user = userEvent.setup();
    useSettings.setState({ mode: "simple" });
    render(<PresetLibrary />);
    await user.click(screen.getByRole("button", { name: /^Klinikum St/ }));
    expect(useSettings.getState().mode).toBe("advanced");
    expect(useTopology.getState().topology.name).toBe("Klinikum St. Anna");
    await user.click(screen.getByRole("button", { name: /^Arztpraxis Dr/ }));
    expect(useSettings.getState().mode).toBe("simple");
  });

  it("nennt den Grund, wenn nichts passt", async () => {
    const user = userEvent.setup();
    render(<PresetLibrary />);
    await user.type(screen.getByRole("searchbox"), "xyz");
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByRole("status")).toHaveTextContent("Kein Preset passt");
  });
});

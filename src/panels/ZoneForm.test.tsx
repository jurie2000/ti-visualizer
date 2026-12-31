import {
  act,
  fireEvent,
  render as rtlRender,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { IDLE } from "../engine/flow/player";
import {
  emptyTopology,
  useSettings,
  useSim,
  useTopology,
  useUi,
} from "../store";
import type { ZoneTool } from "../store/uiStore";
import { ToastProvider } from "../ui/Toast";
import { DetailPanel } from "./DetailPanel";

const render = (ui: ReactElement) => rtlRender(ui, { wrapper: ToastProvider });
/** Ersetzt die Zone durch eine mit baulicher Art und wählt sie. */
const draw = (tool: ZoneTool, label?: string) => {
  useTopology.getState().reset(emptyTopology());
  useTopology.getState().addZone({ x: 0, y: 0, w: 300, h: 200 }, label, tool);
  useUi.getState().select({ kind: "zone", id: "zone-1" });
};
const zones = () => useTopology.getState().topology.zones;

beforeEach(() => {
  useTopology.getState().reset(emptyTopology());
  useSim.setState({ sim: IDLE });
  useSettings.setState({ mode: "advanced" });
  const r = useTopology.getState().addZone({ x: 0, y: 0, w: 300, h: 200 });
  act(() => {
    useUi.getState().select({ kind: "zone", id: r.ok ? (r.id ?? "") : "" });
  });
});

describe("FR-15 Zone bearbeiten im Detailpanel", () => {
  it("#554: Einstellungen stehen ohne Untermenü da, die Art lässt sich nicht ändern", () => {
    const { container } = render(<DetailPanel />);
    expect(screen.getByLabelText("Name")).toBeVisible();
    expect(screen.getByRole("radiogroup", { name: "Form" })).toBeVisible();
    expect(container.querySelector("details")).toBeNull();
    expect(screen.queryByRole("radio", { name: "Stockwerk" })).toBeNull();
    expect(screen.queryByText("Beim Verschieben")).toBeNull();
  });

  it("[B-21] #558: nennt, woran die Gebäudeart erkannt ist, eine Wahl schaltet das Erkennen aus", async () => {
    const user = userEvent.setup();
    draw("gebaeude", "Klinik am See");
    render(<DetailPanel />);
    const auto = screen.getByRole("button", { name: /^Automatisch erkennen/ });
    expect(auto).toHaveAttribute("aria-pressed", "true");
    expect(auto).toHaveTextContent("Erkannt am Namen: „Klinik“");
    expect(screen.getByLabelText("Klinik")).toBeChecked();
    await user.click(screen.getByLabelText("Praxis"));
    expect(zones()[0]?.facility).toBe("praxis");
    expect(auto).toHaveAttribute("aria-pressed", "false");
    expect(auto).toHaveTextContent("Aus, du hast Praxis gewählt");
    await user.click(auto);
    expect(zones()[0]).not.toHaveProperty("facility");
    expect(screen.getByLabelText("Klinik")).toBeChecked();
  });

  it("[B-22] #557: die Gebäudekarte nennt die Stockwerke, Knöpfe ergänzen sie, ein Klick wählt", async () => {
    const user = userEvent.setup();
    draw("gebaeude");
    render(<DetailPanel />);
    const list = within(screen.getByRole("region", { name: "Stockwerke" }));
    await user.click(
      list.getByRole("button", { name: "Obergeschoss hinzufügen" }),
    );
    await user.click(list.getByRole("button", { name: "Keller hinzufügen" }));
    expect(
      list.getAllByRole("button", { name: /Räume/ }).map((b) => b.textContent),
    ).toEqual(["1. OG", "EG", "UG"].map((n) => `${n}Noch ohne Räume`));
    await user.click(list.getByRole("button", { name: /^UG/ }));
    expect(
      screen.getByRole("heading", { level: 3, name: "UG" }),
    ).toBeInTheDocument();
  });

  it("[B-16] in Einfach bleiben Form und Farbe", () => {
    useSettings.setState({ mode: "simple" });
    render(<DetailPanel />);
    expect(screen.getByRole("radio", { name: "Ellipse" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Salbei" })).toBeInTheDocument();
  });

  it("benennt eine Zone, Text bleibt Text und Steuerzeichen fallen weg", async () => {
    const user = userEvent.setup();
    render(<DetailPanel />);
    await user.type(screen.getByLabelText("Name"), "<b>Praxis</b>‎{Enter}");
    expect(zones()[0]?.label).toBe("<b>Praxis</b>");
    expect(
      screen.getByRole("heading", { name: "<b>Praxis</b>" }),
    ).toBeInTheDocument();
    expect(document.querySelector("h3 b")).toBeNull();
  });

  it("zeigt zu lange Namen als Fehler und behält den alten Namen", async () => {
    const user = userEvent.setup();
    render(<DetailPanel />);
    await user.click(screen.getByLabelText("Name"));
    await user.paste("x".repeat(101));
    await user.tab();
    expect(await screen.findByRole("alert")).toHaveTextContent("höchstens 100");
    expect(zones()[0]).not.toHaveProperty("label");
  });

  it("#556: 13 Standardfarben mit Namen, ein Klick färbt", async () => {
    const user = userEvent.setup();
    render(<DetailPanel />);
    const colors = within(screen.getByRole("radiogroup", { name: "Farbe" }));
    expect(colors.getAllByRole("radio")).toHaveLength(13);
    expect(colors.getByRole("radio", { name: "Salbei" })).toBeChecked();
    await user.click(colors.getByRole("radio", { name: "Blau" }));
    expect(zones()[0]?.tone).toBe("blue");
  });

  it("#556: eigene Farbe per Regler (ein Schritt je Zug), Zahl oder Hex-Wert, Ungültiges fällt zurück", async () => {
    const user = userEvent.setup();
    act(() => {
      useTopology.getState().setZone("zone-1", { tone: "#102030" });
    });
    render(<DetailPanel />);
    await user.click(
      screen.getByRole("button", { name: /^Eigene Farbe mischen/ }),
    );
    const steps = useTopology.getState().past.length;
    const red = screen.getByRole("slider", { name: "Rot" });
    for (const value of ["100", "200", "255"])
      fireEvent.change(red, { target: { value } });
    expect(zones()[0]?.tone).toBe("#102030");
    fireEvent.pointerUp(red);
    expect(zones()[0]?.tone).toBe("#ff2030");
    expect(useTopology.getState().past).toHaveLength(steps + 1);
    const blue = screen.getByRole("spinbutton", { name: "Blau als Zahl" });
    fireEvent.change(blue, { target: { value: "300" } });
    fireEvent.blur(blue);
    expect(zones()[0]?.tone).toBe("#ff20ff");
    const hex = screen.getByLabelText("Hex-Wert");
    await user.clear(hex);
    await user.type(hex, "3A7CA5{Enter}");
    expect(zones()[0]?.tone).toBe("#3a7ca5");
    await user.clear(hex);
    await user.type(hex, "#12");
    expect(hex).toBeInvalid();
    await user.tab();
    expect(hex).toHaveValue("#3a7ca5");
    expect(zones()[0]?.tone).toBe("#3a7ca5");
  });

  it("[B-2] die Ebene ändert sich in Schritten, der vorgegebene Name folgt, eine belegte ist gesperrt", async () => {
    const user = userEvent.setup();
    draw("stockwerk");
    render(<DetailPanel />);
    const lower = screen.getByRole("button", { name: "Eine Ebene tiefer" });
    const higher = screen.getByRole("button", { name: "Eine Ebene höher" });
    await user.click(lower);
    expect(zones()[0]).toMatchObject({ level: -1, label: "UG" });
    expect(screen.getByText("1. Untergeschoss")).toBeInTheDocument();
    await user.click(higher);
    act(() => {
      useTopology
        .getState()
        .addZone({ x: 0, y: -300, w: 300, h: 200 }, undefined, "stockwerk");
    });
    expect(higher).toBeDisabled();
    expect(lower).toBeEnabled();
  });

  it("T-715: Form als Kacheln Rechteck/Ellipse, Standard Rechteck, keine Zahlenfelder", async () => {
    const user = userEvent.setup();
    render(<DetailPanel />);
    expect(screen.getByRole("radio", { name: "Rechteck" })).toBeChecked();
    expect(screen.queryByLabelText("Breite")).toBeNull();
    expect(screen.queryByLabelText("Höhe")).toBeNull();
    await user.click(screen.getByRole("radio", { name: "Ellipse" }));
    expect(zones()[0]?.shape).toBe("ellipse");
    expect(screen.getByRole("radio", { name: "Ellipse" })).toBeChecked();
  });

  it("T-715: listet die Geräte in der Zone (Ellipse zählt das Rechteck), Klick wählt das Gerät", async () => {
    const user = userEvent.setup();
    useTopology.getState().setZone(zones()[0]?.id ?? "", { shape: "ellipse" });
    useTopology.getState().addNode("pc", { x: 20, y: 20 });
    useTopology.getState().addNode("pc", { x: 900, y: 20 });
    render(<DetailPanel />);
    const box = within(screen.getByRole("region", { name: "Geräte darin" }));
    expect(box.getAllByRole("button")).toHaveLength(1);
    await user.click(box.getByRole("button"));
    expect(useUi.getState().selection).toMatchObject({ kind: "node" });
  });

  it("T-717: die Beschreibung gilt nach Verlassen, bleibt Text, leeren löscht sie, zu lang ist ein Fehler", async () => {
    const user = userEvent.setup();
    const { container } = render(<DetailPanel />);
    const feld = screen.getByLabelText("Beschreibung");
    await user.click(feld);
    await user.paste("Labor\n<b>fett</b>");
    await user.tab();
    expect(zones()[0]?.description).toBe("Labor\n<b>fett</b>");
    expect(container.querySelector("b")).toBeNull();
    await user.click(feld);
    await user.paste("x".repeat(2001));
    await user.tab();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "höchstens 2000",
    );
    expect(zones()[0]?.description).toBe("Labor\n<b>fett</b>");
    await user.clear(feld);
    await user.tab();
    expect(zones()[0]).not.toHaveProperty("description");
  });

  it("T-717: die Beschreibung gibt es nur bei Zonen, nicht bei Geräten", () => {
    useTopology.getState().addNode("pc", { x: 20, y: 20 });
    const id = useTopology.getState().topology.nodes[0]?.id ?? "";
    act(() => {
      useUi.getState().select({ kind: "node", id });
    });
    render(<DetailPanel />);
    expect(screen.queryByLabelText("Beschreibung")).toBeNull();
  });

  it("entfernt die Zone, hebt die Auswahl auf und ist rückgängig machbar", async () => {
    const user = userEvent.setup();
    render(<DetailPanel />);
    await user.click(screen.getByRole("button", { name: "Zone entfernen" }));
    expect(zones()).toEqual([]);
    expect(useUi.getState().selection).toBeUndefined();
    act(() => {
      useTopology.getState().undo();
    });
    expect(zones()).toHaveLength(1);
  });

  it("[B-12] nennt die Art, nur Raum und Stockwerk gehen samt Inhalt", async () => {
    const user = userEvent.setup();
    render(<DetailPanel />);
    const all = () =>
      screen.queryByRole("button", { name: "Samt Inhalt entfernen" });
    expect(all()).toBeNull();
    act(() => {
      draw("raum");
    });
    expect(
      screen.getByRole("button", { name: "Raum entfernen" }),
    ).toBeVisible();
    await user.click(all() as HTMLElement);
    expect(zones()).toEqual([]);
  });

  it("[B-14] versetzt die Tür eines Raums und spiegelt ihn, je ein Schritt", async () => {
    const user = userEvent.setup();
    act(() => {
      draw("raum");
      useTopology.getState().addNode("pc", { x: 10, y: 20 });
    });
    render(<DetailPanel />);
    const doors = within(screen.getByRole("radiogroup", { name: "Tür" }));
    expect(doors.getAllByRole("radio")).toHaveLength(12);
    expect(doors.getByLabelText("Unten rechts")).toBeChecked();
    await user.click(doors.getByLabelText("Links, oben"));
    expect(zones()[0]?.door).toEqual({ side: "left", at: "start" });
    await user.click(
      screen.getByRole("button", { name: "Waagerecht spiegeln" }),
    );
    expect(zones()[0]?.door).toEqual({ side: "right", at: "start" });
    expect(useTopology.getState().topology.nodes[0]?.position).toEqual({
      x: 142,
      y: 20,
    });
    act(() => {
      useTopology.getState().undo();
    });
    expect(zones()[0]?.door).toEqual({ side: "left", at: "start" });
    act(() => {
      draw("stockwerk");
    });
    expect(
      screen.queryByRole("button", { name: "Senkrecht spiegeln" }),
    ).toBeNull();
  });

  it("sperrt die Eingaben während der Simulation", () => {
    useSim.setState({ sim: { ...IDLE, status: "running" } });
    render(<DetailPanel />);
    expect(screen.getByLabelText("Name")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Zone entfernen" }),
    ).toBeDisabled();
  });
});

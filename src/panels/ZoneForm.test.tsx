import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { IDLE } from "../engine/simulation";
import {
  emptyTopology,
  useSettings,
  useSim,
  useTopology,
  useUi,
} from "../store";
import { DetailPanel } from "./DetailPanel";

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
  it("T-715: „Zone bearbeiten“ ist standardmäßig eingeklappt, Klick öffnet, eine andere Zone startet wieder zu", async () => {
    const user = userEvent.setup();
    useTopology.getState().addZone({ x: 400, y: 0, w: 100, h: 100 });
    const { container } = render(<DetailPanel />);
    const fold = () => container.querySelector("details.tiv-fold");
    expect(fold()).not.toHaveAttribute("open");
    await user.click(
      screen.getByText("Zone bearbeiten", { selector: "summary" }),
    );
    expect(fold()).toHaveAttribute("open");
    act(() => {
      useUi.getState().select({ kind: "zone", id: "zone-2" });
    });
    expect(fold()).not.toHaveAttribute("open");
  });

  it("#437: nach dem Aufziehen ist das Namensfeld offen, Entf löscht die Zone nur ohne Eingabe", async () => {
    const user = userEvent.setup();
    render(<DetailPanel />);
    const id = zones()[0]?.id ?? "";
    act(() => {
      useUi.getState().nameZone(id, true);
    });
    const name = screen.getByLabelText("Name");
    expect(name).toHaveFocus();
    await user.keyboard("Praxis{Home}{Delete}{Enter}{Delete}");
    expect(zones()[0]?.label).toBe("raxis");
    act(() => {
      useUi.getState().nameZone(id);
    });
    await user.keyboard("{Delete}{Enter}");
    expect(zones()[0]?.label).toBeUndefined();
    act(() => {
      useUi.getState().nameZone(id, true);
    });
    await user.keyboard("{Delete}");
    expect(zones()).toHaveLength(0);
  });

  it("[B-21] die Gebäudeart gibt es nur am Gebäude, „Automatisch“ nimmt sie zurück (#473)", async () => {
    const user = userEvent.setup();
    render(<DetailPanel />);
    expect(screen.queryByLabelText("Klinik")).toBeNull();
    const id = zones()[0]?.id ?? "";
    act(() => {
      useTopology.getState().setZone(id, { kind: "gebaeude" });
    });
    await user.click(
      screen.getByText("Zone bearbeiten", { selector: "summary" }),
    );
    expect(screen.getByLabelText("Automatisch")).toBeChecked();
    await user.click(screen.getByLabelText("Klinik"));
    expect(zones()[0]?.facility).toBe("klinik");
    act(() => {
      useTopology.getState().setZone(id, { label: "Haupthaus" });
    });
    expect(zones()[0]?.facility).toBe("klinik");
    await user.click(screen.getByLabelText("Automatisch"));
    expect(zones()[0]).not.toHaveProperty("facility");
  });

  it("[B-16] in Einfach gibt es keine Art, Form und Farbe bleiben", () => {
    useSettings.setState({ mode: "simple" });
    render(<DetailPanel />);
    expect(screen.queryByRole("radio", { name: "Stockwerk" })).toBeNull();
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

  it("färbt per Auswahl der festen Töne", async () => {
    const user = userEvent.setup();
    render(<DetailPanel />);
    expect(screen.getAllByRole("radio")).toHaveLength(11);
    await user.click(screen.getByRole("radio", { name: "Akzent" }));
    expect(zones()[0]?.tone).toBe("accent");
  });

  it("[B-1, B-2] macht aus der Zone ein Stockwerk, die Ebene bestimmt den vorgegebenen Namen", async () => {
    const user = userEvent.setup();
    render(<DetailPanel />);
    await user.click(screen.getByRole("radio", { name: "Stockwerk" }));
    expect(zones()[0]).toMatchObject({
      kind: "stockwerk",
      level: 0,
      label: "EG",
      withContents: true,
    });
    const level = screen.getByLabelText("Ebene");
    await user.clear(level);
    await user.type(level, "-1{Enter}");
    expect(zones()[0]).toMatchObject({ level: -1, label: "UG" });
    await user.clear(level);
    await user.type(level, "1,5{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("ganze Zahl");
    await user.click(screen.getByRole("radio", { name: "Zone" }));
    expect(zones()[0]).not.toHaveProperty("kind");
    expect(zones()[0]).not.toHaveProperty("level");
  });

  it("T-712e: jedes Farbfeld trägt Punkt und Namen (nie nur Farbe) und bleibt Radioknopf im Segment", () => {
    const { container } = render(<DetailPanel />);
    const options = container.querySelectorAll(".tiv-seg label[data-tone]");
    expect([...options].map((o) => o.textContent.trim())).toEqual([
      "Salbei",
      "Akzent",
      "Neutral",
    ]);
    expect(container.querySelectorAll(".tiv-seg .tiv-dot")).toHaveLength(3);
  });

  it("T-715: Form als Segment Rechteck/Ellipse, Standard Rechteck, keine Zahlenfelder", async () => {
    const user = userEvent.setup();
    render(<DetailPanel />);
    expect(screen.getByRole("radio", { name: "Rechteck" })).toBeChecked();
    expect(screen.queryByLabelText("Breite")).toBeNull();
    expect(screen.queryByLabelText("Höhe")).toBeNull();
    await user.click(screen.getByRole("radio", { name: "Ellipse" }));
    expect(zones()[0]?.shape).toBe("ellipse");
    expect(screen.getByRole("radio", { name: "Ellipse" })).toBeChecked();
  });

  it("T-715: Beim Verschieben ist ein Segment, Standard nur Zone, wählbar je Zone", async () => {
    const user = userEvent.setup();
    render(<DetailPanel />);
    const group = screen.getByRole("group", { name: "Beim Verschieben" });
    expect(screen.getByRole("radio", { name: "Nur Zone" })).toBeChecked();
    expect(group.querySelector(".tiv-seg")).not.toBeNull();
    await user.click(screen.getByRole("radio", { name: "Zone mit Elementen" }));
    expect(zones()[0]?.withContents).toBe(true);
    expect(
      screen.getByRole("radio", { name: "Zone mit Elementen" }),
    ).toBeChecked();
  });

  it("T-715: listet die Geräte in der Zone (Ellipse zählt das Rechteck), Klick wählt das Gerät", async () => {
    const user = userEvent.setup();
    useTopology.getState().setZone(zones()[0]?.id ?? "", { shape: "ellipse" });
    useTopology.getState().addNode("pc", { x: 20, y: 20 });
    useTopology.getState().addNode("pc", { x: 900, y: 20 });
    render(<DetailPanel />);
    const box = within(
      screen.getByRole("region", { name: "Geräte in der Zone" }),
    );
    expect(box.getAllByRole("button")).toHaveLength(1);
    await user.click(box.getByRole("button"));
    expect(useUi.getState().selection).toMatchObject({ kind: "node" });
  });

  it("T-715: eine leere Zone zeigt „keine“", () => {
    render(<DetailPanel />);
    expect(
      within(
        screen.getByRole("region", { name: "Geräte in der Zone" }),
      ).getByText("keine"),
    ).toBeInTheDocument();
  });

  it("T-717: leere Beschreibung zeigt den Standardtext, eigener Text ersetzt ihn, leeren stellt ihn wieder her", async () => {
    const user = userEvent.setup();
    const { container } = render(<DetailPanel />);
    const anzeige = () =>
      container.querySelector(".tiv-dbody--text")?.textContent;
    expect(anzeige()).toMatch(/^Zonen gliedern die Fläche/);
    const feld = screen.getByLabelText("Beschreibung");
    await user.click(feld);
    await user.paste("Labor im ersten Stock\nnur Mitarbeitende");
    await user.tab();
    expect(zones()[0]?.description).toBe(
      "Labor im ersten Stock\nnur Mitarbeitende",
    );
    expect(anzeige()).toBe("Labor im ersten Stock\nnur Mitarbeitende");
    await user.clear(feld);
    await user.tab();
    expect(zones()[0]).not.toHaveProperty("description");
    expect(anzeige()).toMatch(/^Zonen gliedern die Fläche/);
  });

  it("T-717: Markup in der Beschreibung bleibt Text, zu lange Beschreibung ist ein Fehler", async () => {
    const user = userEvent.setup();
    const { container } = render(<DetailPanel />);
    const feld = screen.getByLabelText("Beschreibung");
    await user.click(feld);
    await user.paste("<img src=x onerror=1><b>fett</b>");
    await user.tab();
    expect(container.querySelector(".tiv-dbody--text")?.textContent).toBe(
      "<img src=x onerror=1><b>fett</b>",
    );
    expect(container.querySelector("img, .tiv-dbody b")).toBeNull();
    await user.click(feld);
    await user.paste("x".repeat(2001));
    await user.tab();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "höchstens 2000",
    );
    expect(zones()[0]?.description).toBe("<img src=x onerror=1><b>fett</b>");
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
      useTopology.getState().setZone(zones()[0]?.id ?? "", { kind: "raum" });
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
      useTopology.getState().setZone(zones()[0]?.id ?? "", { kind: "raum" });
      useTopology.getState().addNode("pc", { x: 10, y: 20 });
    });
    render(<DetailPanel />);
    const group = (name: string) =>
      within(screen.getByRole("group", { name, hidden: true }));
    const side = group("Tür an der Wand");
    expect(side.getByLabelText("Unten")).toBeChecked();
    await user.click(side.getByLabelText("Links"));
    expect(zones()[0]?.door).toEqual({ side: "left", at: "end" });
    await user.click(group("Lage der Tür").getByLabelText("Oben"));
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
      useTopology.getState().setZone(zones()[0]?.id ?? "", {
        kind: "stockwerk",
      });
    });
    expect(zones()[0]).not.toHaveProperty("door");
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

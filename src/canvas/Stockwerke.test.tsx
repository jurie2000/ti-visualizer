import { ReactFlowProvider } from "@xyflow/react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadCatalog } from "../schema";
import {
  DEFAULT_VIEW,
  emptyTopology,
  openTopology,
  useFile,
  useSettings,
  useSim,
  useTopology,
  useUi,
} from "../store";
import { ToastProvider } from "../ui/Toast";
import { Canvas } from "./Canvas";

const preset = (id: string) => {
  const p = loadCatalog().presets.find((x) => x.id === id);
  if (!p) throw new Error(`Preset ${id} fehlt`);
  return p.topology;
};

const wrapper = ({ children }: { children: ReactNode }) => (
  <ToastProvider>
    <ReactFlowProvider>{children}</ReactFlowProvider>
  </ToastProvider>
);
const bar = () => screen.getByRole("group", { name: "Stockwerke" });
const floorButton = (name: string) =>
  within(bar()).getByRole("button", { name });
const shownDevices = () =>
  [...document.querySelectorAll(".react-flow__node-device")].map((n) =>
    n.getAttribute("data-id"),
  );

beforeEach(() => {
  useSettings.setState({ mode: "advanced", reduceMotion: true });
  useUi.setState({ selection: undefined, view: DEFAULT_VIEW });
  useTopology.getState().reset(preset("klinikum"));
  useSim.getState().close();
});

describe("Grundriss (B-7, B-8)", () => {
  it("[B-7] die Leiste nennt die Stockwerke von oben nach unten", () => {
    render(<Canvas />, { wrapper });
    expect(
      within(bar())
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Alle", "2. OG", "1. OG", "EG", "UG"]);
    expect(floorButton("Alle")).toHaveAttribute("aria-pressed", "true");
  });

  it("[B-7] ohne Stockwerk gibt es keine Leiste", () => {
    useTopology.getState().reset(preset("praxis"));
    render(<Canvas />, { wrapper });
    expect(screen.queryByRole("group", { name: "Stockwerke" })).toBeNull();
  });

  // Kleines Gebäude: userEvent braucht auf dem Klinikum in der CI bis zu 5 s
  it("[B-7] die Leiste geht per Tastatur", async () => {
    const user = userEvent.setup();
    useTopology.getState().reset(emptyTopology());
    const area = { x: 0, y: 0, w: 900, h: 400 };
    useTopology.getState().addZone(area, undefined, "stockwerk");
    useTopology
      .getState()
      .addZone({ ...area, y: -500 }, undefined, "stockwerk");
    render(<Canvas />, { wrapper });
    floorButton("EG").focus();
    await user.keyboard("{Enter}");
    expect(floorButton("EG")).toHaveAttribute("aria-pressed", "true");
  });

  it("[B-7] zeigt nur das gewählte Stockwerk, „Alle“ wieder jedes Gerät", async () => {
    render(<Canvas />, { wrapper });
    const all = shownDevices().length;
    fireEvent.click(floorButton("EG"));
    expect(floorButton("EG")).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => {
      expect(shownDevices()).toContain("na_pc");
    });
    expect(shownDevices()).not.toContain("core");
    expect(shownDevices()).not.toContain("gw1");
    expect(screen.queryByRole("group", { name: /^Raum: Labor/ })).toBeNull();
    fireEvent.click(floorButton("Alle"));
    expect(shownDevices()).toHaveLength(all);
  });

  it("[B-8] ein Verweis am Steigschacht wechselt das Stockwerk", () => {
    render(<Canvas />, { wrapper });
    fireEvent.click(floorButton("EG"));
    const links = screen.getByRole("list", {
      name: "Weiter auf anderen Stockwerken",
    });
    fireEvent.click(
      within(links).getByRole("button", { name: /▼ UG: .*\(Netzwerkraum\)/ }),
    );
    expect(useUi.getState().view.floor).toBe("z-ug");
    expect(
      within(
        screen.getByRole("list", { name: "Weiter auf anderen Stockwerken" }),
      ).getAllByRole("button", { name: /▶ Außerhalb/ }).length,
    ).toBeGreaterThan(0);
  });

  it("[B-7] ein woanders gewähltes oder neues Gerät bleibt sichtbar", () => {
    render(<Canvas />, { wrapper });
    act(() => {
      useUi.getState().setView({ floor: "z-eg" });
    });
    act(() => {
      useUi.getState().select({ kind: "node", id: "core" });
    });
    expect(useUi.getState().view.floor).toBe("z-ug");
    act(() => {
      useTopology.getState().addNode("pc", { x: 3000, y: 0 });
    });
    expect(useUi.getState().view.floor).toBeUndefined();
  });

  it("[B-7] ein gelöschtes Stockwerk oder eine andere Topologie zeigt wieder alles", () => {
    render(<Canvas />, { wrapper });
    act(() => {
      useUi.getState().setView({ floor: "z-eg" });
    });
    act(() => {
      useTopology.getState().removeZone("z-eg");
    });
    expect(useUi.getState().view.floor).toBeUndefined();
    act(() => {
      useUi.getState().setView({ floor: "z-ug" });
      useFile.setState({ baseline: useTopology.getState().topology });
      openTopology(preset("praxis"));
    });
    expect(useUi.getState().view.floor).toBeUndefined();
  });
});

describe("Löschen (B-12)", () => {
  const zoneIds = () => useTopology.getState().topology.zones.map((z) => z.id);

  it("[B-12] das Kontextmenü entfernt ein Stockwerk samt Räumen und Geräten", () => {
    const before = useTopology.getState().topology;
    render(<Canvas />, { wrapper });
    const node = document.querySelector('.react-flow__node[data-id="z-eg"]');
    if (!node) throw new Error("Stockwerk fehlt");
    fireEvent.contextMenu(node, { button: 2 });
    expect(screen.getAllByRole("menuitem").map((m) => m.textContent)).toEqual([
      "Stockwerk entfernen",
      "Samt Inhalt entfernen",
    ]);
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Samt Inhalt entfernen" }),
    );
    const after = useTopology.getState().topology;
    expect(zoneIds()).toContain("z-ug");
    expect(zoneIds()).not.toContain("z-eg");
    expect(after.nodes.map((n) => n.id)).toContain("core");
    expect(after.nodes.map((n) => n.id)).not.toContain("na_pc");
    expect(
      after.edges.some((e) => e.ends.some((end) => end.node === "na_pc")),
    ).toBe(false);
    act(() => {
      useTopology.getState().undo();
    });
    expect(useTopology.getState().topology).toEqual(before);
  });

  it("[B-12] während der Simulation ist das Entfernen gesperrt", () => {
    render(<Canvas />, { wrapper });
    act(() => {
      useSim
        .getState()
        .begin("Test", "na_pc", [
          { label: "Schritt", text: "", nodes: ["na_pc"], edges: [] },
        ]);
    });
    const node = document.querySelector('.react-flow__node[data-id="z-eg"]');
    if (!node) throw new Error("Stockwerk fehlt");
    fireEvent.contextMenu(node, { button: 2 });
    fireEvent.click(
      screen.getByRole("menuitem", { name: /^Stockwerk entfernen/ }),
    );
    expect(zoneIds()).toContain("z-eg");
  });
});

describe("Treppenhaus und Fahrstuhl (B-15)", () => {
  const access = () =>
    useTopology
      .getState()
      .topology.zones.filter((z) => z.kind === "stockwerk")
      .map((z) => z.access);

  it("[B-15] gilt für alle Stockwerke, auch neue, und führt von Stockwerk zu Stockwerk", () => {
    render(<Canvas />, { wrapper });
    expect(screen.queryByRole("button", { name: /hoch: / })).toBeNull();
    act(() => {
      useTopology.getState().setZone("z-eg", { access: "fahrstuhl" });
    });
    expect(access()).toEqual(Array(4).fill("fahrstuhl"));
    act(() => {
      useUi.getState().setView({ floor: "z-eg" });
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Fahrstuhl hoch: 1. OG" }),
    );
    expect(floorButton("1. OG")).toHaveAttribute("aria-pressed", "true");
    expect(useUi.getState().selection).toBeUndefined();
    fireEvent.click(
      screen.getByRole("button", { name: "Fahrstuhl hoch: 2. OG" }),
    );
    expect(screen.queryByRole("button", { name: /hoch: / })).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Fahrstuhl runter: 1. OG" }),
    );
    expect(useUi.getState().view.floor).toBe("z-og1");
    act(() => {
      useTopology
        .getState()
        .addZone({ x: 0, y: -900, w: 900, h: 400 }, undefined, "stockwerk");
    });
    expect(access()).toHaveLength(5);
    expect(access()).toEqual(Array(5).fill("fahrstuhl"));
    act(() => {
      useTopology.getState().setZone("z-og2", { access: "none" });
    });
    expect(access().some(Boolean)).toBe(false);
  });

  it("[B-15] geht per Tastatur, ohne das Stockwerk zu wählen", async () => {
    const user = userEvent.setup();
    const { reset, addZone, setZone } = useTopology.getState();
    reset(emptyTopology());
    const area = { x: 0, y: 0, w: 900, h: 400 };
    const eg = addZone(area, undefined, "stockwerk");
    addZone({ ...area, y: -500 }, undefined, "stockwerk");
    setZone((eg.ok && eg.id) || "", { access: "treppenhaus" });
    render(<Canvas />, { wrapper });
    screen.getByRole("button", { name: "Treppenhaus hoch: 1. OG" }).focus();
    await user.keyboard("{Enter}");
    expect(floorButton("1. OG")).toHaveAttribute("aria-pressed", "true");
    expect(useUi.getState().selection).toBeUndefined();
  });
});

describe("Simulation im Grundriss (B-11)", () => {
  // EG, Weg durch den Schacht ins UG, weiter nach draußen
  const nodes = ["na_pc", "na_sw", "core", "rt1", "gw1"];
  const edges = ["e-na_pc-na_sw", "e-na_sw-core", "e-core-rt1", "e-gw1-rt1"];
  const step = (list: string[]) => ({
    label: "Schritt",
    text: "",
    nodes: list,
    edges: edges.filter((e) => list.some((n) => e.includes(n))),
  });
  const begin = (floor: string | undefined) => {
    render(<Canvas />, { wrapper });
    act(() => {
      useUi.getState().setView({ floor });
      useSim
        .getState()
        .begin("Test", "na_pc", [step(nodes), step(["na_pc", "na_sw"])]);
    });
  };
  const shownFloor = () => useUi.getState().view.floor;
  const arrive = () => {
    if (!document.querySelector(".tiv-packet")) throw new Error("Paket fehlt");
    // Länger als jede Teilstrecke; die nächste beginnt erst nach dem Zeichnen
    act(() => {
      vi.advanceTimersByTime(20_000);
    });
  };
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"],
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("[B-11] folgt dem Paket und bleibt außerhalb beim letzten Stockwerk", () => {
    useSettings.setState({ reduceMotion: false });
    begin("z-og2");
    expect(shownFloor()).toBe("z-eg");
    arrive();
    expect(shownFloor()).toBe("z-eg");
    arrive();
    expect(shownFloor()).toBe("z-ug");
    arrive();
    act(() => {
      useSim.getState().send("pause");
    });
    // Das Ziel gw1 liegt außerhalb
    expect(shownFloor()).toBe("z-ug");
  });

  it("[B-11] springt beim Schrittwechsel nicht in ein Stockwerk, das das Paket nicht erreicht (#495)", () => {
    useSettings.setState({ reduceMotion: false });
    render(<Canvas />, { wrapper });
    const floors: (string | undefined)[] = [];
    act(() => {
      useUi.getState().setView({ floor: "z-og2" });
      useSim
        .getState()
        .begin("Test", "na_pc", [
          step(nodes),
          step(["gw1", "rt1", "core", "na_sw"]),
        ]);
    });
    arrive();
    arrive();
    arrive();
    expect(shownFloor()).toBe("z-ug");
    const off = useUi.subscribe((s) => floors.push(s.view.floor));
    // Die alte Teilstrecke 3 wäre im neuen Schritt der Switch im EG
    act(() => {
      useSim.getState().send("next");
    });
    off();
    expect(floors.filter((f) => f !== "z-ug")).toEqual([]);
  });

  it("[B-11] zeigt die Geräte des Schritts außerhalb des Gebäudes mit ihrer Leitung (#495)", async () => {
    begin("z-ug");
    await waitFor(() => {
      expect(shownDevices()).toContain("gw1");
    });
    act(() => {
      useSim.getState().send("next");
    });
    await waitFor(() => {
      expect(shownDevices()).not.toContain("gw1");
    });
  });

  it("[B-11] zeigt das ganze Haus, solange das Paket zwischen zwei Stockwerken läuft (#495)", async () => {
    useSettings.setState({ reduceMotion: false });
    begin("z-eg");
    await waitFor(() => {
      expect(shownDevices()).not.toContain("core");
    });
    arrive();
    await waitFor(() => {
      expect(shownDevices()).toEqual(
        expect.arrayContaining(["na_sw", "core", "gw1"]),
      );
    });
    arrive();
    expect(shownFloor()).toBe("z-ug");
    await waitFor(() => {
      expect(shownDevices()).not.toContain("na_sw");
    });
  });

  it("[B-11] zeigt bei reduzierter Bewegung und im Einzelschritt das Ziel", () => {
    begin("z-og2");
    // Erster Schritt endet außerhalb: das Stockwerk bleibt
    expect(shownFloor()).toBe("z-og2");
    act(() => {
      useSim.getState().send("next");
    });
    expect(shownFloor()).toBe("z-eg");
  });

  it("[B-11] „Alle“ bleibt stehen", () => {
    begin(undefined);
    act(() => {
      useSim.getState().send("next");
    });
    expect(shownFloor()).toBeUndefined();
  });
});

describe("Nur im Modus Erweitert (B-16)", () => {
  const zoneIds = () =>
    [...document.querySelectorAll(".react-flow__node-zone")].map((n) =>
      n.getAttribute("data-id"),
    );
  const setMode = (mode: "simple" | "advanced") => {
    act(() => {
      useSettings.setState({ mode });
    });
  };

  it("[B-16] Einfach zeigt alle Geräte ohne Gebäude, zurück in Erweitert ist es unverändert da", async () => {
    render(<Canvas />, { wrapper });
    const before = useTopology.getState().topology;
    const all = shownDevices().length;
    const zones = zoneIds().length;
    fireEvent.click(floorButton("EG"));
    await waitFor(() => {
      expect(shownDevices().length).toBeLessThan(all);
    });
    setMode("simple");
    await waitFor(() => {
      expect(shownDevices()).toHaveLength(all);
    });
    expect(zoneIds()).toEqual([]);
    expect(screen.queryByRole("group", { name: "Stockwerke" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Raum aufziehen" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Rechteck als Zone aufziehen" }),
    ).toBeInTheDocument();
    expect(useTopology.getState().topology).toBe(before);
    setMode("advanced");
    await waitFor(() => {
      expect(zoneIds()).toHaveLength(zones);
    });
  });

  it("[R-1] die 3D-Ansicht gibt es nur in Erweitert, der Wechsel nach Einfach führt zum Plan (#471)", async () => {
    render(<Canvas />, { wrapper });
    expect(
      screen.getByRole("button", { name: "3D-Ansicht" }),
    ).toBeInTheDocument();
    act(() => {
      useUi.getState().setView({ space: true });
    });
    setMode("simple");
    await waitFor(() => {
      expect(useUi.getState().view.space).toBe(false);
    });
    expect(screen.queryByRole("button", { name: "3D-Ansicht" })).toBeNull();
  });

  it("[B-16] einfache Zonen bleiben in Einfach sichtbar", () => {
    useTopology.getState().reset(preset("uniklinik"));
    setMode("simple");
    render(<Canvas />, { wrapper });
    expect(zoneIds()).toEqual(
      preset("uniklinik")
        .zones.filter((z) => !z.kind)
        .map((z) => z.id),
    );
  });

  it("[B-16] der Wechsel nach Einfach hebt Auswahl und Werkzeug eines Raums auf", () => {
    render(<Canvas />, { wrapper });
    const room = preset("klinikum").zones.find((z) => z.kind === "raum");
    act(() => {
      useUi.getState().select({ kind: "zone", id: room?.id ?? "" });
      useUi.getState().setZoneTool("raum");
    });
    setMode("simple");
    expect(useUi.getState().selection).toBeUndefined();
    expect(useUi.getState().zoneTool).toBeUndefined();
  });

  it("[B-16] beim Öffnen in Einfach weist ein Hinweis auf Erweitert hin, in Erweitert nicht", () => {
    useTopology.getState().reset(emptyTopology());
    render(<Canvas />, { wrapper });
    const hint = /Der Modus Erweitert zeigt sie/;
    act(() => {
      openTopology(preset("krankenhaus"));
    });
    expect(screen.queryByText(hint)).toBeNull();
    setMode("simple");
    expect(screen.queryByText(hint)).toBeNull();
    act(() => {
      openTopology(preset("krankenhaus"));
    });
    expect(screen.getByText(hint)).toBeInTheDocument();
  });
});

describe("Mehrere Gebäude (B-18, B-19)", () => {
  const add = (x: number, kind: "gebaeude" | "stockwerk", y = 0) => {
    const side = kind === "gebaeude" ? 1200 : 500;
    const r = useTopology
      .getState()
      .addZone({ x, y, w: side, h: side }, undefined, kind);
    return r.ok ? r.id : undefined;
  };
  const device = (type: string, x: number, y = 100) => {
    const r = useTopology.getState().addNode(type, { x, y });
    if (!r.ok || !r.id) throw new Error("addNode");
    return r.id;
  };
  const names = (group: string) =>
    within(screen.getByRole("group", { name: group }))
      .getAllByRole("button")
      .map((b) => b.textContent);
  const pick = (name: string) => {
    fireEvent.click(
      within(screen.getByRole("group", { name: "Gebäude" })).getByRole(
        "button",
        { name },
      ),
    );
  };

  beforeEach(() => {
    useTopology.getState().reset(emptyTopology());
    add(0, "gebaeude");
    add(100, "stockwerk");
    add(100, "stockwerk", 600);
  });

  it("[B-18] ein einzelnes Gebäude ändert die Leiste nicht", () => {
    render(<Canvas />, { wrapper });
    expect(screen.queryByRole("group", { name: "Gebäude" })).toBeNull();
    expect(names("Stockwerke")).toEqual(["Alle", "EG", "UG"]);
  });

  it("[B-18] erst das Gebäude, dann seine Stockwerke", () => {
    add(3000, "gebaeude");
    add(3100, "stockwerk");
    const [a, b, frei] = [
      device("pc", 200),
      device("pc", 3200),
      device("pc", 9000),
    ];
    render(<Canvas />, { wrapper });
    expect(names("Gebäude")).toEqual(["Alle", "Gebäude 1", "Gebäude 2"]);
    expect(screen.queryByRole("group", { name: "Stockwerke" })).toBeNull();
    pick("Gebäude 1");
    expect(names("Stockwerke")).toEqual(["Alle", "EG", "UG"]);
    expect(shownDevices()).toEqual([a]);
    // Auswahl anderswo holt das andere Gebäude, danach alles
    act(() => {
      useUi.getState().select({ kind: "node", id: b });
    });
    expect(shownDevices()).toEqual([b]);
    act(() => {
      useUi.getState().select({ kind: "node", id: frei });
    });
    expect(shownDevices()).toHaveLength(3);
  });

  it("[B-19] ein Verweis nennt das andere Gebäude und führt dorthin", () => {
    add(3000, "gebaeude");
    const other = add(3100, "stockwerk");
    const [pc, sw] = [device("pc", 200), device("switch", 3200)];
    expect(useTopology.getState().connect(pc, sw)).toMatchObject({ ok: true });
    render(<Canvas />, { wrapper });
    pick("Gebäude 1");
    expect(
      screen.getByRole("button", { name: /^▶ Gebäude 2: / }),
    ).toBeInTheDocument();
    fireEvent.click(floorButton("EG"));
    fireEvent.click(screen.getByRole("button", { name: /^▶ Gebäude 2, EG: / }));
    expect(useUi.getState().view.floor).toBe(other);
  });
});

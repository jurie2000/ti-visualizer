import { ReactFlowProvider } from "@xyflow/react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { IDLE } from "../../engine/flow/player";
import {
  emptyTopology,
  useSettings,
  useSim,
  useTopology,
  useUi,
} from "../../store";
import { ToastProvider } from "../../ui/Toast";
import { Canvas } from "../Canvas";
import { MIN_ZONE } from "./ZoneTools";

const wrapper = ({ children }: { children: ReactNode }) => (
  <ToastProvider>
    <ReactFlowProvider>{children}</ReactFlowProvider>
  </ToastProvider>
);
const s = () => useTopology.getState();

beforeEach(() => {
  useSettings.setState({ mode: "advanced" });
  useUi.setState({ selection: undefined });
  useSim.setState({ sim: IDLE });
  s().reset(emptyTopology());
  s().addNode("pc", { x: 40, y: 60 });
  s().addZone({ x: 0, y: 0, w: 300, h: 200 });
  s().setZone("zone-1", { label: "<i>Empfang</i>", withContents: true });
});

describe("FR-15 Zonen auf der Canvas", () => {
  it("zeigt die Zone als Text mit Rolle und Farbe im Namen, nicht als HTML", () => {
    render(<Canvas />, { wrapper });
    const zone = screen.getByRole("group", { name: /^Zone: <i>Empfang<\/i>/ });
    expect(zone).toHaveAttribute("aria-roledescription", "Zone");
    expect(zone).toHaveAccessibleName("Zone: <i>Empfang</i>, Salbei, 1 Geräte");
    expect(document.querySelector(".tiv-zone i")).toBeNull();
  });

  it("wählt die Zone per Enter und verschiebt sie samt Geräten per Pfeiltaste", async () => {
    const user = userEvent.setup();
    render(<Canvas />, { wrapper });
    screen.getByRole("group", { name: /^Zone: / }).focus();
    await user.keyboard("{Enter}");
    expect(useUi.getState().selection).toEqual({ kind: "zone", id: "zone-1" });
    expect(
      screen.getByRole("group", { name: /^Zone: .*, ausgewählt$/ }),
    ).toBeInTheDocument();
    await act(async () => {
      await user.keyboard("{ArrowRight}");
    });
    const { zones, nodes } = s().topology;
    expect(zones[0]?.area.x).toBeGreaterThan(0);
    expect(nodes[0]?.position.x).toBe(40 + (zones[0]?.area.x ?? 0));
  });

  describe("#554 Name im Plan", () => {
    // `fireEvent`: am `mousedown` ohne `view` scheitert d3-drag in jsdom
    const edit = () => {
      const user = userEvent.setup();
      render(<Canvas />, { wrapper });
      fireEvent.click(screen.getByRole("button", { name: "<i>Empfang</i>" }));
      const input = screen.getByRole("textbox", { name: "Name der Zone" });
      expect(input).toHaveFocus();
      return user;
    };
    const label = () => s().topology.zones[0]?.label;

    it("ein Klick macht ihn bearbeitbar, Enter übernimmt, Esc verwirft", async () => {
      const user = edit();
      expect(useUi.getState().selection).toEqual({
        kind: "zone",
        id: "zone-1",
      });
      await user.keyboard("Labor{Enter}");
      expect(label()).toBe("Labor");
      expect(screen.queryByRole("textbox")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Labor" }));
      await user.keyboard("Anders{Escape}");
      expect(label()).toBe("Labor");
      expect(screen.queryByRole("textbox")).toBeNull();
    });

    it("Entf löscht nur eine eben aufgezogene Zone ohne Eingabe (#437)", async () => {
      const user = edit();
      await user.keyboard("{Delete}{Enter}");
      expect(s().topology.zones).toHaveLength(1);
      act(() => {
        useUi.getState().nameZone("zone-1", true);
      });
      await user.keyboard("{Delete}");
      expect(s().topology.zones).toHaveLength(0);
    });

    it("ist während der Simulation gesperrt", () => {
      useSim.setState({ sim: { ...IDLE, status: "running" } });
      render(<Canvas />, { wrapper });
      fireEvent.click(screen.getByRole("button", { name: "<i>Empfang</i>" }));
      expect(screen.queryByRole("textbox")).toBeNull();
      expect(screen.queryByRole("switch")).toBeNull();
    });
  });

  it("[B-3] #555: das Schloss steht an der gewählten und der überfahrenen Zone und schaltet per Tastatur", async () => {
    const user = userEvent.setup();
    render(<Canvas />, { wrapper });
    const lock = () =>
      screen.queryByRole("switch", { name: "Inhalt mitverschieben" });
    expect(lock()).toBeNull();
    const zone = document.querySelector(".tiv-zone");
    if (!zone) throw new Error("Zone fehlt");
    fireEvent.mouseEnter(zone);
    expect(lock()).toBeChecked();
    fireEvent.mouseLeave(zone);
    expect(lock()).toBeNull();
    act(() => {
      useUi.getState().select({ kind: "zone", id: "zone-1" });
    });
    expect(lock()).toHaveTextContent("Inhalt wird mitverschoben");
    lock()?.focus();
    await user.keyboard(" ");
    expect(s().topology.zones[0]?.withContents).toBe(false);
    expect(lock()).not.toBeChecked();
    expect(lock()).toHaveTextContent("Nur die Zone wird verschoben");
  });

  it("T-715: es gibt keinen zweiten Weg „Zone anlegen“, nur die Zeichenleiste", () => {
    render(<Canvas />, { wrapper });
    expect(screen.queryByRole("button", { name: "Zone anlegen" })).toBeNull();
    expect(
      screen.getByRole("group", { name: "Zone zeichnen" }),
    ).toBeInTheDocument();
  });

  it("#172: der Titel klappt die Formen per Klick auf und zu", async () => {
    const user = userEvent.setup();
    render(<Canvas />, { wrapper });
    const titel = screen.getByRole("button", { name: "Zone zeichnen" });
    expect(titel).toHaveAttribute("aria-expanded", "false");
    await user.click(titel);
    expect(titel).toHaveAttribute("aria-expanded", "true");
    await user.click(titel);
    expect(titel).toHaveAttribute("aria-expanded", "false");
  });

  it("[M-19] ein Klick auf die Fläche oder Escape klappt „Zone zeichnen“ zu", async () => {
    const user = userEvent.setup();
    render(<Canvas />, { wrapper });
    const titel = screen.getByRole("button", { name: "Zone zeichnen" });
    const pane = document.querySelector(".react-flow__pane");
    if (!pane) throw new Error("Fläche fehlt");
    await user.click(titel);
    fireEvent.pointerDown(pane);
    expect(titel).toHaveAttribute("aria-expanded", "false");
    await user.click(titel);
    await user.keyboard("{Escape}");
    expect(titel).toHaveAttribute("aria-expanded", "false");
  });

  describe("T-715 Zonen-Werkzeug", () => {
    const flaeche = () => {
      const el = document.querySelector(".tiv-zonedraw");
      if (!el) throw new Error("Zeichenfläche fehlt");
      return el;
    };
    const ziehe = (to: { x: number; y: number }) => {
      fireEvent.pointerDown(flaeche(), { button: 0, clientX: 10, clientY: 10 });
      fireEvent.pointerMove(flaeche(), { clientX: to.x, clientY: to.y });
      fireEvent.pointerUp(flaeche(), { clientX: to.x, clientY: to.y });
    };
    beforeEach(() => {
      // jsdom kennt `setPointerCapture` nicht
      Element.prototype.setPointerCapture = () => undefined;
      s().reset(emptyTopology());
      useUi.setState({ zoneTool: undefined, selection: undefined });
    });

    it("zieht ein Rechteck auf, wählt die Zone und schaltet das Werkzeug ab", async () => {
      const user = userEvent.setup();
      render(<Canvas />, { wrapper });
      const knopf = screen.getByRole("button", { name: /^Rechteck/ });
      await user.click(knopf);
      expect(knopf).toHaveAttribute("aria-pressed", "true");
      ziehe({ x: 210, y: 130 });
      const zone = s().topology.zones[0];
      expect(zone?.area).toEqual({ x: 10, y: 10, w: 200, h: 120 });
      expect(zone?.shape).toBe("rect");
      expect(useUi.getState().selection).toEqual({
        kind: "zone",
        id: "zone-1",
      });
      expect(useUi.getState().zoneTool).toBeUndefined();
      expect(document.querySelector(".tiv-zonedraw")).toBeNull();
    });

    it("zieht eine Ellipse auf und rückwärts (Start rechts unten)", async () => {
      const user = userEvent.setup();
      render(<Canvas />, { wrapper });
      await user.click(screen.getByRole("button", { name: /^Ellipse/ }));
      fireEvent.pointerDown(flaeche(), {
        button: 0,
        clientX: 300,
        clientY: 200,
      });
      fireEvent.pointerMove(flaeche(), { clientX: 100, clientY: 50 });
      fireEvent.pointerUp(flaeche(), { clientX: 100, clientY: 50 });
      const zone = s().topology.zones[0];
      expect(zone?.shape).toBe("ellipse");
      expect(zone?.area).toEqual({ x: 100, y: 50, w: 200, h: 150 });
    });

    it("legt unter der Mindestgröße keine Zone an, das Werkzeug bleibt", async () => {
      const user = userEvent.setup();
      render(<Canvas />, { wrapper });
      await user.click(screen.getByRole("button", { name: /^Rechteck/ }));
      ziehe({ x: 30, y: 25 });
      expect(s().topology.zones).toHaveLength(0);
      expect(useUi.getState().zoneTool).toBe("rect");
    });

    it("Esc und der gleiche Knopf brechen ab", async () => {
      const user = userEvent.setup();
      render(<Canvas />, { wrapper });
      await user.click(screen.getByRole("button", { name: /^Rechteck/ }));
      await user.keyboard("{Escape}");
      expect(useUi.getState().zoneTool).toBeUndefined();
      await user.click(screen.getByRole("button", { name: /^Ellipse/ }));
      await user.click(screen.getByRole("button", { name: /^Ellipse/ }));
      expect(useUi.getState().zoneTool).toBeUndefined();
    });

    it("setzt ein gewähltes Werkzeug zurück, sobald die Simulation startet", () => {
      useUi.setState({ zoneTool: "ellipse" });
      render(<Canvas />, { wrapper });
      expect(screen.getByRole("button", { name: /^Ellipse/ })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      act(() => {
        useSim.setState({ sim: { ...IDLE, status: "running" } });
      });
      expect(useUi.getState().zoneTool).toBeUndefined();
      expect(document.querySelector(".tiv-zonedraw")).toBeNull();
    });

    it("nennt die gewählte Form im Hinweis (nicht nur Farbe)", () => {
      useUi.setState({ zoneTool: "ellipse" });
      render(<Canvas />, { wrapper });
      expect(
        screen.getByText("Ellipse auf der Fläche aufziehen · Esc bricht ab"),
      ).toBeInTheDocument();
    });

    it("sperrt die Werkzeuge während der Simulation", () => {
      useSim.setState({ sim: { ...IDLE, status: "running" } });
      render(<Canvas />, { wrapper });
      expect(screen.getByRole("button", { name: /^Rechteck/ })).toBeDisabled();
    });

    it("zeigt eine Ellipse mit Klasse und Namen der Form", () => {
      s().addZone({ x: 0, y: 0, w: 200, h: 100 }, undefined, "ellipse");
      render(<Canvas />, { wrapper });
      expect(document.querySelector(".tiv-zone.is-ellipse")).not.toBeNull();
      expect(
        screen.getByRole("group", { name: /Ellipse, 0 Geräte/ }),
      ).toBeInTheDocument();
    });
  });

  it("Regression: eine gewählte Zone liegt hinter ihren Geräten, sonst fängt sie deren Mausereignisse ab", () => {
    act(() => {
      useUi.getState().select({ kind: "zone", id: "zone-1" });
    });
    render(<Canvas />, { wrapper });
    const z = (el: Element | null) =>
      Number((el as HTMLElement).style.zIndex || 0);
    const zone = document.querySelector(".react-flow__node-zone");
    const device = document.querySelector(".react-flow__node-device");
    expect(z(zone)).toBeLessThan(z(device));
  });

  describe("T-716 Zone in der Größe ziehen", () => {
    const eckeRechtsUnten = () => {
      const el = document.querySelector<HTMLElement>(
        ".react-flow__resize-control.handle.bottom.right",
      );
      if (!el) throw new Error("Anfasser fehlt");
      return el;
    };
    // d3-drag liest `event.view`; jsdom lässt es im Konstruktor nicht zu
    const maus = (type: string, target: EventTarget, x: number, y: number) => {
      const e = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
        button: 0,
      });
      Object.defineProperty(e, "view", { value: window });
      act(() => {
        target.dispatchEvent(e);
      });
    };
    const ziehe = (dx: number, dy: number) => {
      maus("mousedown", eckeRechtsUnten(), 300, 200);
      maus("mousemove", window, 300 + dx, 200 + dy);
      maus("mouseup", window, 300 + dx, 200 + dy);
    };
    beforeEach(() => {
      s().reset(emptyTopology());
      s().addZone({ x: 0, y: 0, w: 300, h: 200 }, undefined, "ellipse");
      act(() => {
        useUi.getState().select({ kind: "zone", id: "zone-1" });
      });
    });

    it("Anfasser nur bei gewählter, nicht gesperrter Zone", () => {
      render(<Canvas />, { wrapper });
      expect(eckeRechtsUnten()).toBeInTheDocument();
      act(() => {
        useUi.getState().select(undefined);
      });
      expect(document.querySelector(".react-flow__resize-control")).toBeNull();
      act(() => {
        useUi.getState().select({ kind: "zone", id: "zone-1" });
        useSim.setState({ sim: { ...IDLE, status: "running" } });
      });
      expect(document.querySelector(".react-flow__resize-control")).toBeNull();
    });

    it("zieht an der Ecke: neue Größe in einem Schritt, Form bleibt, Geräte bleiben", () => {
      s().addNode("pc", { x: 20, y: 20 });
      render(<Canvas />, { wrapper });
      const vorher = s().past.length;
      ziehe(80, 50);
      const z = s().topology.zones[0];
      expect(z?.area).toEqual({ x: 0, y: 0, w: 380, h: 250 });
      expect(z?.shape).toBe("ellipse");
      expect(s().topology.nodes[0]?.position).toEqual({ x: 20, y: 20 });
      expect(s().past.length).toBe(vorher + 1);
    });

    it("unterschreitet nie die Mindestgröße", () => {
      render(<Canvas />, { wrapper });
      ziehe(-1000, -1000);
      const a = s().topology.zones[0]?.area;
      expect(a?.w).toBe(MIN_ZONE.w);
      expect(a?.h).toBe(MIN_ZONE.h);
    });
  });
});

describe("Räume und Stockwerke (B-1 bis B-6)", () => {
  beforeEach(() => {
    s().reset(emptyTopology());
    s().addZone({ x: 0, y: 0, w: 900, h: 400 }, undefined, "stockwerk");
    s().addZone({ x: 20, y: 20, w: 300, h: 300 }, "Labor", "raum");
    s().addNode("pc", { x: 60, y: 80 });
  });

  it("[B-1] zeigt Art und Name an", () => {
    render(<Canvas />, { wrapper });
    expect(
      screen.getByRole("group", { name: /^Stockwerk: EG, / }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: /^Raum: Labor, / }),
    ).toBeInTheDocument();
  });

  it("[B-6] „Sortieren“ fehlt in Erweitert und ist in Einfach gesperrt", () => {
    render(<Canvas />, { wrapper });
    expect(screen.queryByRole("button", { name: "Sortieren" })).toBeNull();
    act(() => {
      useSettings.setState({ mode: "simple" });
    });
    expect(screen.getByRole("button", { name: "Sortieren" })).toBeDisabled();
  });

  it("[B-2] das nächste Stockwerk kommt oben drauf", () => {
    s().addZone({ x: 0, y: -500, w: 900, h: 400 }, undefined, "stockwerk");
    expect(s().topology.zones.at(-1)).toMatchObject({
      label: "1. OG",
      level: 1,
    });
  });

  it("[B-2] unter dem untersten gezeichnet wird es zum Untergeschoss (#440)", () => {
    for (const y of [420, 840, -500])
      s().addZone({ x: 0, y, w: 900, h: 400 }, undefined, "stockwerk");
    expect(
      s()
        .topology.zones.slice(-3)
        .map((z) => z.label),
    ).toEqual(["UG", "2. UG", "1. OG"]);
  });

  it("[B-3] ein verschobenes Stockwerk nimmt Räume und Geräte in einem Schritt mit", () => {
    s().moveZone("zone-1", { x: 100, y: 50 });
    const { zones, nodes } = s().topology;
    expect(zones.map((z) => [z.area.x, z.area.y])).toEqual([
      [100, 50],
      [120, 70],
    ]);
    expect(nodes[0]?.position).toEqual({ x: 160, y: 130 });
    s().undo();
    expect(s().topology.zones[1]?.area.x).toBe(20);
  });
});

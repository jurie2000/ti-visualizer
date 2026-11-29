import { ReactFlowProvider } from "@xyflow/react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadCatalog } from "../schema";
import { DEFAULT_VIEW, useSettings, useTopology, useUi } from "../store";
import { ToastProvider } from "../ui/Toast";
import { Canvas } from "./Canvas";
import { DRAG_TYPE } from "./deviceStyle";

const praxis = (() => {
  const preset = loadCatalog().presets.find((p) => p.id === "praxis");
  if (!preset) throw new Error("Preset praxis fehlt");
  return preset.topology;
})();

const wrapper = ({ children }: { children: ReactNode }) => (
  <ToastProvider>
    <ReactFlowProvider>{children}</ReactFlowProvider>
  </ToastProvider>
);
const setView = (
  patch: Parameters<ReturnType<typeof useUi.getState>["setView"]>[0],
) => {
  act(() => {
    useUi.getState().setView(patch);
  });
};

beforeEach(() => {
  useSettings.setState({ mode: "advanced", reduceMotion: false });
  useUi.setState({
    tilted: false,
    selection: undefined,
    view: DEFAULT_VIEW,
  });
  useTopology.getState().reset(praxis);
});

describe("T-713a Ansicht-Schalter wirken auf die Fläche", () => {
  it("Verbindungen: aus blendet die Kanten aus", async () => {
    render(<Canvas />, { wrapper });
    await waitFor(() => {
      expect(
        document.querySelectorAll(".react-flow__edge").length,
      ).toBeGreaterThan(0);
    });
    setView({ edges: false });
    await waitFor(() => {
      expect(document.querySelectorAll(".react-flow__edge")).toHaveLength(0);
    });
  });

  it("Zonen: aus blendet die Zonen aus", async () => {
    useTopology.getState().addZone({ x: 0, y: 0, w: 300, h: 200 });
    render(<Canvas />, { wrapper });
    expect(
      document.querySelectorAll(".react-flow__node-zone").length,
    ).toBeGreaterThan(0);
    setView({ zones: false });
    await waitFor(() => {
      expect(document.querySelectorAll(".react-flow__node-zone")).toHaveLength(
        0,
      );
    });
    expect(
      document.querySelectorAll(".react-flow__node-device").length,
    ).toBeGreaterThan(0);
  });

  it("Anschlusspunkte: aus setzt die Klasse, die sie unsichtbar macht", () => {
    render(<Canvas />, { wrapper });
    const flow = document.querySelector(".react-flow");
    expect(flow).not.toHaveClass("is-no-handles");
    setView({ handles: false });
    expect(flow).toHaveClass("is-no-handles");
  });

  it("Minimap: aus entfernt die Übersichtskarte", () => {
    render(<Canvas />, { wrapper });
    expect(screen.getByLabelText("Übersichtskarte")).toBeInTheDocument();
    setView({ minimap: false });
    expect(screen.queryByLabelText("Übersichtskarte")).toBeNull();
  });

  it("T-713b Kantenführung: Kurven zeichnen Bézier, Gebündelt rechtwinklige Wege", async () => {
    render(<Canvas />, { wrapper });
    const ds = () =>
      [...document.querySelectorAll(".react-flow__edge-path")].map(
        (p) => p.getAttribute("d") ?? "",
      );
    await waitFor(() => {
      expect(ds().length).toBeGreaterThan(0);
    });
    expect(ds().every((d) => d.includes(" C "))).toBe(true);
    setView({ route: "ortho" });
    await waitFor(() => {
      expect(
        ds().every((d) => !d.includes(" C ") && d.split(" L ").length === 4),
      ).toBe(true);
    });
  });

  it("T-713b Protokoll-Labels: Alle, Wichtige (ohne einfache Kabel und WLAN), Keine", async () => {
    render(<Canvas />, { wrapper });
    const count = () => document.querySelectorAll(".tiv-edge-label").length;
    await waitFor(() => {
      expect(count()).toBeGreaterThan(0);
    });
    const all = count();
    setView({ labels: "key" });
    await waitFor(() => {
      expect(count()).toBeLessThan(all);
    });
    expect(count()).toBeGreaterThan(0);
    setView({ labels: "none" });
    await waitFor(() => {
      expect(count()).toBe(0);
    });
  });
});

describe("I-1 bis I-5 Isometrische Ansicht", () => {
  // Sofortiger Wechsel (I-6 bei reduzierter Bewegung)
  beforeEach(() => {
    useSettings.setState({ reduceMotion: true });
  });

  it("setzt Klasse und Projektion, nimmt die Minimap weg und hebt alles beim Zurückschalten auf", async () => {
    render(<Canvas />, { wrapper });
    const flow = document.querySelector<HTMLElement>(".react-flow");
    expect(flow).not.toHaveClass("is-iso");
    setView({ iso: true });
    expect(flow).toHaveClass("is-iso");
    const viewport = document.querySelector<HTMLElement>(
      ".react-flow__viewport",
    );
    expect(viewport?.style.getPropertyValue("--tiv-vp")).toMatch(
      /^translate\(/,
    );
    expect(flow?.style.getPropertyValue("--tiv-iso")).toContain(
      "rotate(45deg)",
    );
    expect(flow?.style.getPropertyValue("--tiv-unrot")).toContain(
      "rotate(-45deg)",
    );
    expect(screen.queryByLabelText("Übersichtskarte")).toBeNull();
    setView({ iso: false });
    expect(flow).not.toHaveClass("is-iso");
    expect(viewport?.style.getPropertyValue("--tiv-vp")).toBe("");
    expect(flow?.style.getPropertyValue("--tiv-unrot")).toBe("");
    await waitFor(() => {
      expect(screen.getByLabelText("Übersichtskarte")).toBeInTheDocument();
    });
  });

  it("I-8 Kantenlabels stehen nur in der isometrischen Ansicht aufrecht", async () => {
    render(<Canvas />, { wrapper });
    const label = () =>
      document.querySelector<HTMLElement>(".tiv-edge-label")?.style.transform;
    await waitFor(() => {
      expect(label()).toBeTruthy();
    });
    expect(label()).not.toContain("--tiv-unrot");
    setView({ iso: true });
    await waitFor(() => {
      expect(label()).toContain("var(--tiv-unrot)");
    });
    setView({ iso: false });
    await waitFor(() => {
      expect(label()).not.toContain("--tiv-unrot");
    });
  });

  it("sperrt Ziehen und Verbinden, Rückschalten gibt beides frei", async () => {
    render(<Canvas />, { wrapper });
    const dragging = () =>
      document.querySelectorAll(".react-flow__node-device.draggable").length;
    const connectable = () =>
      document.querySelectorAll(".react-flow__handle.connectable").length;
    await waitFor(() => {
      expect(dragging()).toBeGreaterThan(0);
    });
    expect(connectable()).toBeGreaterThan(0);
    setView({ iso: true });
    await waitFor(() => {
      expect(dragging()).toBe(0);
      expect(connectable()).toBe(0);
    });
    setView({ iso: false });
    await waitFor(() => {
      expect(dragging()).toBeGreaterThan(0);
    });
    expect(connectable()).toBeGreaterThan(0);
  });

  it("legt beim Ablegen aus der Palette nichts an", async () => {
    render(<Canvas />, { wrapper });
    setView({ iso: true });
    const before = useTopology.getState().topology.nodes.length;
    const type = loadCatalog().deviceTypes[0]?.id ?? "";
    const flow = document.querySelector(".react-flow") as HTMLElement;
    fireEvent.drop(flow, {
      dataTransfer: {
        getData: (t: string) => (t === DRAG_TYPE ? type : ""),
        files: { item: () => null },
        items: [],
        types: [DRAG_TYPE],
      },
    });
    expect(useTopology.getState().topology.nodes).toHaveLength(before);
    await screen.findByText(/isometrischen Ansicht/);
  });

  it("I-4 sperrt Gelenkpunkte und Zonen-Anfasser, das Zonenwerkzeug fällt zurück", async () => {
    const edgeId = praxis.edges[0]?.id ?? "";
    useTopology.getState().addZone({ x: 0, y: 0, w: 300, h: 200 });
    const zoneId = useTopology.getState().topology.zones.at(-1)?.id ?? "";
    const points = () =>
      screen.queryAllByRole("button", { name: /^Gelenkpunkt / }).length;
    const resizers = () =>
      document.querySelectorAll(
        ".react-flow__node-zone .react-flow__resize-control",
      ).length;
    render(<Canvas />, { wrapper });
    act(() => {
      useUi.getState().select({ kind: "edge", id: edgeId });
    });
    await waitFor(() => {
      expect(points()).toBeGreaterThan(0);
    });
    act(() => {
      useUi.getState().select({ kind: "zone", id: zoneId });
    });
    expect(resizers()).toBeGreaterThan(0);

    act(() => {
      useUi.getState().select({ kind: "edge", id: edgeId });
    });
    setView({ iso: true });
    expect(points()).toBe(0);
    act(() => {
      useUi.getState().select({ kind: "zone", id: zoneId });
    });
    expect(resizers()).toBe(0);

    setView({ iso: false });
    act(() => {
      useUi.getState().setZoneTool("rect");
    });
    expect(useUi.getState().zoneTool).toBe("rect");
    setView({ iso: true });
    await waitFor(() => {
      expect(useUi.getState().zoneTool).toBeUndefined();
    });
  });

  it("verwirft ein begonnenes Verbinden per Klick beim Umschalten", async () => {
    const user = userEvent.setup();
    render(<Canvas />, { wrapper });
    const target = () =>
      document.querySelector(
        '.react-flow__node[data-id="rt1"] .tiv-handle--target',
      );
    const source = document.querySelector<HTMLElement>(
      '.react-flow__node[data-id="sw1"] .tiv-handle--source',
    );
    if (!source) throw new Error("Punkt fehlt");
    await user.click(source);
    expect(target()).toHaveClass("is-active");
    setView({ iso: true });
    await waitFor(() => {
      expect(target()).not.toHaveClass("is-active");
    });
  });

  it("I-8 Klick auf das Etikett wählt das Gerät, Rechtsklick öffnet sein Menü", async () => {
    render(<Canvas />, { wrapper });
    setView({ iso: true });
    const label = await waitFor(() => {
      const el = document.querySelector<HTMLElement>(
        '.react-flow__node-isoLabel[data-id="pc1~label"]',
      );
      if (!el) throw new Error("Etikett fehlt");
      return el;
    });
    fireEvent.click(label);
    expect(useUi.getState().selection).toEqual({ kind: "node", id: "pc1" });
    fireEvent.contextMenu(label, { button: 2 });
    expect(await screen.findByRole("menu")).toBeInTheDocument();
  });

  it("bleibt beim Ersetzen der Topologie isometrisch, Geräte und Etiketten erscheinen", async () => {
    render(<Canvas />, { wrapper });
    setView({ iso: true });
    const other = loadCatalog().presets.find((p) => p.id !== "praxis");
    if (!other) throw new Error("zweites Preset fehlt");
    act(() => {
      useTopology.getState().replace(other.topology);
    });
    const devices = other.topology.nodes.length;
    await waitFor(() => {
      expect(
        document.querySelectorAll(".react-flow__node-device"),
      ).toHaveLength(devices);
    });
    expect(
      document.querySelectorAll(".react-flow__node-isoLabel"),
    ).toHaveLength(devices);
    expect(document.querySelector(".react-flow")).toHaveClass("is-iso");
    setView({ iso: false });
    expect(useUi.getState().tilted).toBe(false);
  });
});

describe("I-6 Kippen der Ebene", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const angle = (flow: HTMLElement | null) =>
    parseFloat(
      /rotate\(([\d.]+)deg\)/.exec(
        flow?.style.getPropertyValue("--tiv-iso") ?? "",
      )?.[1] ?? "NaN",
    );

  it("Systemeinstellung „reduzierte Bewegung“ schaltet sofort", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: true,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }));
    render(<Canvas />, { wrapper });
    const flow = document.querySelector<HTMLElement>(".react-flow");
    setView({ iso: true });
    expect(angle(flow)).toBe(45);
    expect(useUi.getState().tilted).toBe(true);
    setView({ iso: false });
    expect(flow).not.toHaveClass("is-iso");
    expect(useUi.getState().tilted).toBe(false);
  });

  it("kippt animiert, bleibt beim Zurückschalten gesperrt und gibt am Ende frei", async () => {
    render(<Canvas />, { wrapper });
    const flow = document.querySelector<HTMLElement>(".react-flow");
    const dragging = () =>
      document.querySelectorAll(".react-flow__node-device.draggable").length;
    await waitFor(() => {
      expect(dragging()).toBeGreaterThan(0);
    });
    useSettings.setState({ reduceMotion: false });
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"],
    });
    setView({ iso: true });
    expect(angle(flow)).toBe(0);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    const mid = angle(flow);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(45);
    setView({ iso: false });
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(flow).toHaveClass("is-iso");
    expect(dragging()).toBe(0);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(flow).not.toHaveClass("is-iso");
    expect(useUi.getState().tilted).toBe(false);
    vi.useRealTimers();
    await waitFor(() => {
      expect(dragging()).toBeGreaterThan(0);
    });
  });

  it("Umkehr mitten in der Kippung sinkt von der aktuellen Lage und endet flach", () => {
    render(<Canvas />, { wrapper });
    const flow = document.querySelector<HTMLElement>(".react-flow");
    useSettings.setState({ reduceMotion: false });
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"],
    });
    setView({ iso: true });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    const mid = angle(flow);
    setView({ iso: false });
    act(() => {
      vi.advanceTimersByTime(50);
    });
    const down = angle(flow);
    expect(down).toBeLessThan(mid);
    expect(down).toBeGreaterThan(0);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(flow?.style.getPropertyValue("--tiv-iso")).toBe("");
    expect(useUi.getState().tilted).toBe(false);
  });
});

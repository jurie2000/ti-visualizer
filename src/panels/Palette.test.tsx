import { ReactFlowProvider } from "@xyflow/react";
import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { IDLE } from "../engine/simulation";
import { ToastProvider } from "../ui/Toast";
import { Canvas } from "../canvas/Canvas";
import { DRAG_TYPE } from "../canvas/deviceStyle";
import { useCatalog, useSettings, useSim, useTopology, useUi } from "../store";
import { ALL, Palette } from "./Palette";
import { PalettePanel } from "./PalettePanel";

const empty = { ...useTopology.getState().topology, nodes: [], edges: [] };
const count = () => useTopology.getState().topology.nodes.length;
const pvsCount = () =>
  useTopology.getState().topology.nodes.filter((n) => n.type === "pvs").length;

beforeEach(() => {
  useSettings.setState({ mode: "advanced" });
  useTopology.getState().reset(empty);
});

describe("Palette", () => {
  it("gruppiert nach Kategorie, klappt ein und zeigt nur platzierbare Typen", async () => {
    const user = userEvent.setup();
    render(<Palette menu={ALL} onAdd={() => undefined} />);
    const head = screen.getByRole("button", { name: /^Software/ });
    expect(head).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("button", {
        name: "PVS Praxisverwaltungssystem hinzufügen",
      }),
    ).toBeVisible();
    await user.click(head);
    expect(head).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("button", {
        name: "PVS Praxisverwaltungssystem hinzufügen",
      }),
    ).not.toBeInTheDocument();
    const placeable = useCatalog
      .getState()
      .catalog.deviceTypes.filter((d) => d.placeable).length;
    expect(
      screen.getAllByRole("button", { name: / hinzufügen$/, hidden: true }),
    ).toHaveLength(placeable);
  });

  it("bietet den KSR nur in Erweitert an, platziert bleibt er in Einfach sichtbar (#279)", () => {
    const ksr = () =>
      screen.queryByRole("button", { name: /^KSR .* hinzufügen$/ });
    render(
      <ToastProvider>
        <ReactFlowProvider>
          <PalettePanel menu={ALL} />
          <Canvas />
        </ReactFlowProvider>
      </ToastProvider>,
    );
    expect(ksr()).toBeVisible();
    act(() => {
      useTopology.getState().addNode("ksr", { x: 0, y: 0 });
      useSettings.setState({ mode: "simple" });
    });
    expect(ksr()).toBeNull();
    expect(document.querySelectorAll(".react-flow__node-device")).toHaveLength(
      1,
    );
  });

  it("sucht nach Name und Kürzel und meldet keine Treffer", async () => {
    const user = userEvent.setup();
    render(<Palette menu={ALL} onAdd={() => undefined} />);
    const search = screen.getByRole("searchbox", { name: "Geräte suchen" });
    await user.type(search, "konnektor");
    const items = screen.getAllByRole("button", { name: / hinzufügen$/ });
    expect(items.length).toBeGreaterThan(0);
    expect(items.length).toBeLessThan(5);
    await user.clear(search);
    await user.type(search, "gibtesnicht");
    expect(screen.getByRole("status")).toHaveTextContent("Kein Gerät gefunden");
  });

  it("pinnt ein Gerät in die Gruppe Angepinnt", async () => {
    const user = userEvent.setup();
    render(<Palette menu={ALL} onAdd={() => undefined} />);
    await user.click(
      screen.getAllByRole("button", { name: /anpinnen$/ })[0] as HTMLElement,
    );
    const group = screen
      .getByRole("button", { name: /Angepinnt/ })
      .closest("section") as HTMLElement;
    expect(within(group).getAllByRole("listitem")).toHaveLength(1);
  });

  it("fügt per Enter hinzu, beliebig oft je Typ", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <ReactFlowProvider>
          <PalettePanel menu={ALL} />
        </ReactFlowProvider>
      </ToastProvider>,
    );
    const add = screen.getByRole("button", {
      name: "PVS Praxisverwaltungssystem hinzufügen",
    });
    add.focus();
    await user.keyboard("{Enter}{Enter}{Enter}");
    expect(pvsCount()).toBe(3);
  });

  it("T-703 meldet onAdded nur bei tatsächlich hinzugefügtem Gerät", async () => {
    const user = userEvent.setup();
    const onAdded = vi.fn();
    render(
      <ToastProvider>
        <ReactFlowProvider>
          <PalettePanel menu={ALL} onAdded={onAdded} />
        </ReactFlowProvider>
      </ToastProvider>,
    );
    const add = screen.getByRole("button", {
      name: "PVS Praxisverwaltungssystem hinzufügen",
    });
    useSim.setState({ sim: { ...IDLE, status: "running" } });
    await user.click(add);
    expect(onAdded).not.toHaveBeenCalled();
    useSim.setState({ sim: IDLE });
    await user.click(add);
    expect(onAdded).toHaveBeenCalledTimes(1);
  });

  it("#234: Hinzufügen per Klick wählt nichts aus (Detailpanel bleibt zu)", async () => {
    const user = userEvent.setup();
    useUi.setState({ selection: undefined });
    render(
      <ToastProvider>
        <ReactFlowProvider>
          <PalettePanel menu={ALL} />
        </ReactFlowProvider>
      </ToastProvider>,
    );
    await user.click(
      screen.getByRole("button", {
        name: "PVS Praxisverwaltungssystem hinzufügen",
      }),
    );
    expect(pvsCount()).toBe(1);
    expect(useUi.getState().selection).toBeUndefined();
  });

  it("fügt per Drop auf die Canvas hinzu", () => {
    render(
      <ToastProvider>
        <ReactFlowProvider>
          <Canvas />
        </ReactFlowProvider>
      </ToastProvider>,
    );
    const pane = document.querySelector(".react-flow") as HTMLElement;
    const dataTransfer = {
      types: [DRAG_TYPE],
      getData: (t: string) => (t === DRAG_TYPE ? "pvs" : ""),
      files: { item: () => null },
      items: [],
    };
    useUi.setState({ selection: undefined });
    const drop = createEvent.drop(pane, { dataTransfer });
    // jsdom kennt DragEvent nicht: ohne echte Koordinaten wäre die Position NaN
    Object.defineProperties(drop, {
      clientX: { value: 200 },
      clientY: { value: 100 },
    });
    fireEvent(pane, drop);
    expect(count()).toBe(1);
    expect(pvsCount()).toBe(1);
    expect(useUi.getState().selection).toBeUndefined(); // #234
  });

  it("ignoriert fremde Drops", () => {
    render(
      <ToastProvider>
        <ReactFlowProvider>
          <Canvas />
        </ReactFlowProvider>
      </ToastProvider>,
    );
    const pane = document.querySelector(".react-flow") as HTMLElement;
    fireEvent.drop(pane, {
      dataTransfer: {
        types: [],
        getData: () => "",
        files: { item: () => null },
        items: [],
      },
    });
    expect(count()).toBe(0);
  });

  it("[M-1] ein Menü zeigt nur seine Kategorie, die Suche geht über alle", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <Palette menu="Software" onAdd={() => undefined} />,
    );
    const items = () => screen.getAllByRole("button", { name: / hinzufügen$/ });
    const software = items().length;
    expect(
      screen.getByRole("button", {
        name: "PVS Praxisverwaltungssystem hinzufügen",
      }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Switch / })).toBeNull();
    await user.type(screen.getByRole("searchbox"), "switch");
    expect(screen.getAllByRole("button", { name: /^Switch / })).not.toEqual([]);
    // Ein anderes Menü beginnt ohne Suche
    rerender(<Palette menu={ALL} onAdd={() => undefined} />);
    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(items().length).toBeGreaterThan(software);
  });
});

describe("Ziehen mit dem Finger (M-14, #538)", () => {
  const los = () => {
    const onAdd = vi.fn();
    const flaeche = document.createElement("div");
    flaeche.className = "react-flow";
    // jsdom kennt keine Lage: Es zählt, was unter dem Finger liegt
    document.elementFromPoint = () => flaeche;
    render(<Palette menu={ALL} onAdd={onAdd} />, {
      container: document.body.appendChild(document.createElement("aside")),
    });
    const el = screen.getByRole("button", { name: /^PVS .* hinzufügen$/ });
    Object.defineProperty(el.closest("aside"), "scrollHeight", { value: 999 });
    const touches = (x: number, y: number) => ({
      touches: [{ clientX: x, clientY: y }],
    });
    return { onAdd, el, touches };
  };
  const geist = () => document.querySelector(".tiv-palette__ghost");

  it("seitlich zieht sofort und legt an der Stelle des Fingers ab", () => {
    const { onAdd, el, touches } = los();
    fireEvent.touchStart(el, touches(10, 10));
    fireEvent.touchMove(el, touches(60, 20));
    expect(geist()).toBeInTheDocument();
    expect(el.closest("aside")).toHaveAttribute("data-away");
    fireEvent.touchEnd(el, { touches: [] });
    expect(onAdd).toHaveBeenCalledExactlyOnceWith("pvs", { x: 60, y: 20 });
    expect(geist()).toBeNull();
    expect(el.closest("aside")).not.toHaveAttribute("data-away");
  });

  it("senkrecht scrollt, nach kurzem Halten zieht es", () => {
    vi.useFakeTimers();
    const { onAdd, el, touches } = los();
    fireEvent.touchStart(el, touches(10, 10));
    fireEvent.touchMove(el, touches(12, 60));
    fireEvent.touchEnd(el, { touches: [] });
    expect(onAdd).not.toHaveBeenCalled();
    fireEvent.touchStart(el, touches(10, 10));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(geist()).toBeInTheDocument();
    fireEvent.touchMove(el, touches(12, 12));
    fireEvent.touchMove(el, touches(12, 60));
    fireEvent.touchEnd(el, { touches: [] });
    expect(onAdd).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it("außerhalb der Fläche, mit zwei Fingern und nach Abbruch kommt nichts hinzu", () => {
    const { onAdd, el, touches } = los();
    document.elementFromPoint = () => document.body;
    fireEvent.touchStart(el, touches(10, 10));
    expect(fireEvent.contextMenu(el)).toBe(false);
    fireEvent.touchMove(el, touches(60, 10));
    fireEvent.touchEnd(el, { touches: [] });
    fireEvent.touchStart(el, touches(10, 10));
    fireEvent.touchStart(el, {
      touches: [...touches(10, 10).touches, ...touches(90, 90).touches],
    });
    fireEvent.touchMove(el, touches(60, 10));
    expect(geist()).toBeNull();
    expect(onAdd).not.toHaveBeenCalled();
  });
});

import { ReactFlowProvider } from "@xyflow/react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import * as THREE from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { isFree } from "../../engine/plan/space";
import { spaceGap, spaceOf } from "../../engine/plan/space";
import { loadCatalog, type Topology } from "../../schema";
import {
  DEFAULT_VIEW,
  emptyTopology,
  useScenario,
  useSettings,
  useSim,
  useTopology,
  useUi,
} from "../../store";
import { ToastProvider } from "../../ui/Toast";
import { Canvas } from "../Canvas";
import { NODE_SIZE } from "../../engine/plan/sizes";
import { withoutDataCentre } from "../../test/withoutDataCentre";

/** Letztes Bild: jsdom hat kein WebGL, der Ersatz merkt sich Szene und Kamera. */
const shot = vi.hoisted(
  () =>
    ({ shadows: 0, ratio: 1, blank: true, card: "NVIDIA" }) as {
      scene: THREE.Scene;
      camera: THREE.Camera;
      shadows: number;
      ratio: number;
      blank: boolean;
      card: string;
    },
);
vi.mock("three", async (original) => ({
  ...(await original<typeof THREE>()),
  WebGLRenderer: class {
    domElement: HTMLCanvasElement;
    shadowMap = {
      set needsUpdate(on: boolean) {
        if (on) shot.shadows++;
      },
    };
    constructor({ canvas }: { canvas: HTMLCanvasElement }) {
      this.domElement = canvas;
    }
    /** Leert wie im Browser die Zeichenfläche. */
    setPixelRatio(ratio: number) {
      shot.ratio = ratio;
      shot.blank = true;
    }
    getContext() {
      return {
        getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 0 }),
        getParameter: () => shot.card,
      };
    }
    getPixelRatio() {
      return shot.ratio;
    }
    /** Leert wie im Browser die Zeichenfläche. */
    setSize() {
      shot.blank = true;
    }
    dispose() {}
    render(scene: THREE.Scene, camera: THREE.Camera) {
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      Object.assign(shot, { scene, camera, blank: false });
    }
  },
}));

// Der Aufbau samt Szene braucht in der CI ein Mehrfaches der lokalen Zeit
vi.setConfig({ testTimeout: 20_000 });
const [W, H] = [1200, 800];
beforeAll(async () => {
  await import("./SpaceView");
}, 30_000);
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "clientWidth", "get").mockReturnValue(
    W,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "clientHeight", "get").mockReturnValue(
    H,
  );
  vi.spyOn(
    HTMLCanvasElement.prototype,
    "getBoundingClientRect",
  ).mockReturnValue(new DOMRect(0, 0, W, H));
  // Das Gelände bleibt in jsdom ungemalt
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  HTMLCanvasElement.prototype.setPointerCapture = () => undefined;
  HTMLCanvasElement.prototype.releasePointerCapture = () => undefined;
  useSettings.setState({ mode: "advanced", reduceMotion: true });
  useUi.setState({
    selection: undefined,
    view: { ...DEFAULT_VIEW, space: true },
  });
  const haus = loadCatalog().presets.find((p) => p.id === "krankenhaus");
  if (haus) useTopology.getState().reset(withoutDataCentre(haus.topology));
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** Zwei Bilder: Zeichnen ist auf das nächste verschoben. */
const frames = () =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 60));
  });
const open = async (topology?: Topology) => {
  if (topology) useTopology.getState().reset(topology);
  render(
    <ToastProvider>
      <ReactFlowProvider>
        <Canvas />
      </ReactFlowProvider>
    </ToastProvider>,
  );
  const canvas = await screen.findByRole("img", { name: /^3D-Ansicht/ });
  await frames();
  return canvas;
};
/** Klick auf die Szene über einer Stelle im Plan. */
const tap = (canvas: HTMLElement, x: number, y: number) => {
  const at = { ...onScreen(x, y), pointerId: 1 };
  fireEvent.pointerDown(canvas, at);
  fireEvent.pointerUp(canvas, at);
  fireEvent.click(canvas, at);
};
/** Öffnet das geschlossene Haus der Vorlage (R-15). */
const enter = (canvas: HTMLElement) => {
  const { zones } = useTopology.getState().topology;
  const area = zones.find((z) => z.level === 0)?.area;
  if (!area) throw new Error("Erdgeschoss fehlt");
  tap(canvas, area.x + area.w / 2, area.y + area.h / 2);
};
const TOOLS = /^(Nach (links|rechts) drehen|Verkleinern|Vergrößern)$/;
const press = async (name: string) => {
  if (TOOLS.test(name) && !screen.queryByRole("button", { name }))
    fireEvent.click(screen.getByRole("button", { name: "Drehen" }));
  fireEvent.click(screen.getByRole("button", { name }));
  await frames();
};
/** Blickrichtung der Kamera, im Grundriss und zur Senkrechten. */
const view = () => {
  const d = new THREE.Vector3();
  shot.camera.getWorldDirection(d);
  return {
    around: Math.atan2(-d.x, -d.z),
    down: Math.acos(-d.y),
    at: shot.camera.position.clone(),
  };
};
/** Stelle eines Punkts im Plan auf dem Bildschirm. */
const onScreen = (x: number, y: number) => {
  const { zones } = useTopology.getState().topology;
  const s = spaceOf(zones, spaceGap(zones))({ x, y });
  const p = new THREE.Vector3(s.x, s.up, s.y).project(shot.camera);
  return { clientX: ((p.x + 1) / 2) * W, clientY: ((1 - p.y) / 2) * H };
};

describe("[R-1] Blick der 3D-Ansicht", () => {
  it("passt beim Öffnen alles ein", async () => {
    await open();
    for (const n of useTopology.getState().topology.nodes) {
      const { clientX, clientY } = onScreen(n.position.x, n.position.y);
      expect(clientX).toBeGreaterThan(0);
      expect(clientX).toBeLessThan(W);
      expect(clientY).toBeGreaterThan(0);
      expect(clientY).toBeLessThan(H);
    }
  });

  it("„Übersicht“ und „Von oben“ füllen die Fläche neben dem offenen Detailpanel (#443)", async () => {
    await open();
    const side = document.createElement("div");
    side.className = "tiv-side--right";
    side.dataset["open"] = "true";
    const panel = side.appendChild(document.createElement("aside"));
    vi.spyOn(panel, "offsetWidth", "get").mockReturnValue(344);
    document.body.append(side);
    for (const name of ["Übersicht", "Von oben"]) {
      await press(name);
      const all = new THREE.Box2();
      shot.scene.traverse((o) => {
        // Kabel und die Schattenfläche zählen nicht
        if (
          !(o instanceof THREE.Mesh) ||
          !o.userData["id"] ||
          o instanceof LineSegments2
        )
          return;
        const at = (o as THREE.Mesh).geometry.getAttribute("position");
        for (let i = 0; i < at.count; i++) {
          const p = new THREE.Vector3().fromBufferAttribute(at, i);
          p.applyMatrix4(o.matrixWorld).project(shot.camera);
          all.expandByPoint(
            new THREE.Vector2(((p.x + 1) / 2) * W, ((1 - p.y) / 2) * H),
          );
        }
      });
      // Neben Panel und Inseln, unter der Kopfzeile (M-15)
      const free = new THREE.Box2(
        new THREE.Vector2(120, 72),
        new THREE.Vector2(W - 344 - 120, H),
      );
      expect(free.containsBox(all)).toBe(true);
      const size = all.getSize(new THREE.Vector2());
      const room = free.getSize(new THREE.Vector2());
      expect(Math.max(size.x / room.x, size.y / room.y)).toBeGreaterThan(0.79);
    }
    side.remove();
  });

  it("dreht, zoomt und schaut von oben", async () => {
    await open();
    const first = view();
    await press("Nach rechts drehen");
    expect(view().around - first.around).toBeCloseTo(Math.PI / 4);
    await press("Nach links drehen");
    expect(view().around).toBeCloseTo(first.around);
    await press("Vergrößern");
    expect(view().at.y).toBeLessThan(first.at.y);
    await press("Verkleinern");
    expect(view().at.y).toBeCloseTo(first.at.y);
    await press("Von oben");
    expect(view().down).toBeLessThan(0.02);
    await press("Übersicht");
    expect(view().down).toBeCloseTo(first.down);
  });

  it("fliegt ohne reduzierte Bewegung in mehreren Bildern", async () => {
    useSettings.setState({ reduceMotion: false });
    await open();
    await act(() => new Promise((done) => setTimeout(done, 500)));
    const from = view().around;
    fireEvent.click(screen.getByRole("button", { name: "Drehen" }));
    fireEvent.click(screen.getByRole("button", { name: "Nach rechts drehen" }));
    await act(() => new Promise((done) => setTimeout(done, 150)));
    const mid = view().around - from;
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(Math.PI / 4);
  });

  it("[R-5] rückt an ein gewähltes Stockwerk heran", async () => {
    await open();
    const far = view().at;
    act(() => {
      useUi.getState().setView({ floor: "z-ug" });
    });
    await frames();
    expect(view().at.y).toBeLessThan(far.y);
  });
});

describe("[R-8] Auswahl in der 3D-Ansicht", () => {
  /** Klickt auf die Mitte eines Geräts, `move` zieht vor dem Loslassen. */
  const click = (canvas: HTMLElement, id: string, move = 0) => {
    const node = useTopology.getState().topology.nodes.find((n) => n.id === id);
    if (!node) throw new Error(id);
    const at = onScreen(
      node.position.x + NODE_SIZE.width / 2,
      node.position.y + NODE_SIZE.height / 2,
    );
    fireEvent.pointerDown(canvas, { ...at, pointerId: 1 });
    const to = { ...at, clientX: at.clientX + move };
    fireEvent.pointerUp(canvas, { ...to, pointerId: 1 });
    fireEvent.click(canvas, to);
    return to;
  };
  const outlines = () => {
    let n = 0;
    shot.scene.traverse((o) => {
      if (o instanceof THREE.LineSegments && !(o instanceof THREE.GridHelper))
        n++;
    });
    return n;
  };

  it("Klick wählt das Gerät und umrandet es, daneben hebt auf, Ziehen wählt nicht", async () => {
    const canvas = await open();
    await press("Von oben");
    expect(outlines()).toBe(0);
    click(canvas, "vsdm1", 40);
    expect(useUi.getState().selection).toBeUndefined();
    const at = click(canvas, "vsdm1");
    expect(useUi.getState().selection).toEqual({ kind: "node", id: "vsdm1" });
    await frames();
    expect(outlines()).toBe(1);
    fireEvent.pointerMove(canvas, { ...at, buttons: 0 });
    expect(canvas).toHaveClass("is-hit");
    fireEvent.pointerMove(canvas, { clientX: 1, clientY: 1, buttons: 0 });
    expect(canvas).not.toHaveClass("is-hit");
    fireEvent.pointerDown(canvas, { clientX: 1, clientY: 1, pointerId: 1 });
    fireEvent.click(canvas, { clientX: 1, clientY: 1 });
    expect(useUi.getState().selection).toBeUndefined();
    await frames();
    expect(outlines()).toBe(0);
  });

  it("ein gewähltes Kabel wird breiter", async () => {
    enter(await open());
    await frames();
    const id = useTopology.getState().topology.edges[0]?.id;
    const width = () => {
      let w = 0;
      shot.scene.traverse((o) => {
        if (o instanceof LineSegments2 && o.userData["id"] === id)
          w = o.material.linewidth;
      });
      return w;
    };
    const before = width();
    act(() => {
      useUi.getState().select({ kind: "edge", id: id ?? "" });
    });
    await frames();
    expect(width()).toBe(before + 3);
    act(() => {
      useUi.getState().select(undefined);
    });
    await frames();
    expect(width()).toBe(before);
  });

  it("Rechtsklick auf Gerät und Name öffnet das Kontextmenü", async () => {
    const canvas = await open();
    await press("Von oben");
    fireEvent.contextMenu(canvas, click(canvas, "vsdm1"));
    expect(await screen.findByRole("menu")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    const name = screen.getByRole("button", { name: /^VSDM.*: / });
    fireEvent.focus(name);
    fireEvent.blur(name);
    fireEvent.contextMenu(name);
    expect(await screen.findByRole("menu")).toBeInTheDocument();
  });

  it("das Menü am Gerät zeigt keine Aktionen (#585)", async () => {
    enter(await open());
    await frames();
    const pc = screen.getAllByRole("button", { name: /^PC: / })[0];
    if (!pc) throw new Error("PC fehlt");
    fireEvent.contextMenu(pc);
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual([
      "Details",
      "Ausfall simulieren",
    ]);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
  });

  it("nur Geräte mit Aktionen tragen eine Marke, gewartet wird im offenen Haus (#493)", async () => {
    await open();
    const pcs = () => screen.queryAllByRole("button", { name: /^PC: / });
    expect(pcs()).toHaveLength(0);
    const { nodes } = useTopology.getState().topology;
    const pc = nodes.find((n) => n.type === "pc");
    if (!pc) throw new Error("PC fehlt");
    act(() => {
      useUi.getState().setAim({ action: "x", nodes: [pc.id], waiting: true });
    });
    await frames();
    expect(pcs().filter((b) => b.matches(".is-pin.is-aimed"))).toHaveLength(1);
    const quiet = document.querySelector(".tiv-space__name.is-quiet");
    expect(quiet).toHaveClass("is-off");
    fireEvent.pointerEnter(quiet as Element);
    await frames();
    expect(quiet).not.toHaveClass("is-off");
    act(() => {
      useUi.getState().setAim(undefined);
    });
  });

  it("nach einer Größenänderung ist die Szene sofort wieder gezeichnet (#544)", async () => {
    const observe = vi.spyOn(ResizeObserver.prototype, "observe");
    const canvas = await open();
    const i = observe.mock.calls.findIndex(([el]) => el === canvas);
    const size = observe.mock.contexts[i] as {
      callback: () => void;
    };
    act(() => {
      size.callback();
    });
    expect(shot.blank).toBe(false);
  });

  it("beim Drehen bleibt der Schatten stehen und wird nach dem Loslassen einmal erneuert (#539)", async () => {
    const canvas = await open();
    const area = useTopology
      .getState()
      .topology.zones.find((z) => z.level === 0)?.area;
    if (!area) throw new Error("Erdgeschoss fehlt");
    const at = {
      ...onScreen(area.x + area.w / 2, area.y + area.h / 2),
      pointerId: 1,
      button: 2,
      buttons: 2,
    };
    fireEvent.pointerDown(canvas, at);
    fireEvent.contextMenu(canvas, at);
    fireEvent.pointerUp(canvas, at);
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Haus öffnen" }),
    );
    await frames();
    await frames();
    const drag = { ...at, button: 0, buttons: 1 };
    fireEvent.pointerDown(canvas, drag);
    const before = shot.shadows;
    for (const dx of [40, 80, 160, 320]) {
      fireEvent.pointerMove(canvas, { ...drag, clientX: at.clientX + dx });
      await frames();
    }
    expect(shot.shadows).toBe(before);
    fireEvent.pointerUp(canvas, { ...drag, clientX: at.clientX + 320 });
    await frames();
    expect(shot.shadows).toBe(before + 1);
  });

  it("beim Ziehen sinkt die Pixeldichte auf 1 und kehrt danach zurück (#575)", async () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const canvas = await open();
    const at = { ...onScreen(600, 350), pointerId: 1, buttons: 1 };
    fireEvent.pointerDown(canvas, at);
    expect(shot.blank).toBe(false);
    fireEvent.pointerMove(canvas, { ...at, clientX: at.clientX + 80 });
    expect(shot.ratio).toBe(1);
    fireEvent.pointerUp(canvas, { ...at, clientX: at.clientX + 80 });
    expect(shot.ratio).toBe(2);
    vi.unstubAllGlobals();
  });

  it("am Haus öffnet und schließt das Menü nur, erst beim Loslassen und nicht nach dem Ziehen (#487)", async () => {
    const canvas = await open();
    const area = useTopology
      .getState()
      .topology.zones.find((z) => z.level === 0)?.area;
    if (!area) throw new Error("Erdgeschoss fehlt");
    const at = {
      ...onScreen(area.x + area.w / 2, area.y + area.h / 2),
      pointerId: 1,
      button: 2,
      buttons: 2,
    };
    const right = (to: number) => {
      fireEvent.pointerDown(canvas, at);
      fireEvent.contextMenu(canvas, at);
      expect(screen.queryByRole("menu")).toBeNull();
      fireEvent.pointerUp(canvas, { ...at, clientX: at.clientX + to });
    };
    right(40);
    expect(screen.queryByRole("menu")).toBeNull();
    right(0);
    const items = screen.getAllByRole("menuitem");
    expect(items.map((i) => i.textContent)).toEqual(["Haus öffnen"]);
    fireEvent.click(screen.getByRole("menuitem"));
    await frames();
    fireEvent.contextMenu(
      screen.getAllByRole("button", { name: /^Raum: / })[0] as Element,
    );
    expect(screen.getByRole("menuitem")).toHaveTextContent("Haus schließen");
  });

  it("unter der Maus leuchtet das Haus oder Gerät auf, auch knapp daneben (#486)", async () => {
    const canvas = await open();
    const area = useTopology
      .getState()
      .topology.zones.find((z) => z.level === 0)?.area;
    if (!area) throw new Error("Erdgeschoss fehlt");
    const house = onScreen(area.x + area.w / 2, area.y + area.h / 2);
    fireEvent.pointerMove(canvas, house);
    expect(screen.getByText("Haus öffnen")).toBeVisible();
    fireEvent.pointerLeave(canvas);
    expect(screen.getByText("Haus öffnen")).not.toBeVisible();
    await press("Von oben");
    const name = screen.getByRole("button", { name: /^VSDM.*: / });
    const { clientX, clientY } = click(canvas, "vsdm1");
    fireEvent.pointerMove(canvas, { clientX: clientX + 9, clientY });
    expect(name).toHaveClass("is-over");
    fireEvent.pointerLeave(canvas);
    expect(name).not.toHaveClass("is-over");
    fireEvent.pointerEnter(name);
    expect(name).toHaveClass("is-over");
  });

  it("Planungswerkzeuge fehlen, der Abstand hebt offene Häuser samt Wänden (#485, #489)", async () => {
    const canvas = await open();
    for (const name of ["Zone zeichnen", "Rückgängig"])
      expect(screen.queryByRole("group", { name })).toBeNull();
    expect(screen.queryByRole("slider")).toBeNull();
    enter(canvas);
    await frames();
    const tallest = () => {
      let h = 0;
      shot.scene.traverse((o) => {
        if (
          o instanceof THREE.Mesh &&
          o.geometry instanceof THREE.PlaneGeometry &&
          // Das Gelände ist auch eine Fläche
          !o.geometry.hasAttribute("color")
        )
          h = Math.max(h, o.geometry.parameters.height);
      });
      return h;
    };
    const before = tallest();
    fireEvent.change(screen.getByRole("slider"), { target: { value: "800" } });
    await frames();
    expect(tallest()).toBeGreaterThan(before * 2);
    fireEvent.click(screen.getByRole("button", { name: "Szenario" }));
    expect(useScenario.getState().open).toBe(true);
    act(() => {
      useScenario.getState().setOpen(false);
      useUi.getState().setView({ floorGap: undefined });
    });
  });

  it("die offene Begleitkarte verdeckt die Szene nicht", async () => {
    await open();
    const node = useTopology.getState().topology.nodes[0]?.position;
    if (!node) throw new Error("Gerät fehlt");
    const before = onScreen(node.x, node.y).clientX;
    act(() => {
      useUi.setState({
        guide: { preset: "krankenhaus", view: "open", done: [] },
      });
    });
    await frames();
    expect(onScreen(node.x, node.y).clientX - before).toBeCloseTo(184);
    act(() => {
      useUi.setState({ guide: undefined });
    });
  });
});

it("[R-13] speichert die Ansicht samt Namen als Bild (#463)", async () => {
  enter(await open());
  await frames();
  const texts: string[] = [];
  const own: Record<string, unknown> = {
    fillText: (text: string) => texts.push(text),
    measureText: () => ({ width: 10 }),
  };
  const pen = new Proxy(own, {
    get: (known, key: string) => known[key] ?? (() => undefined),
  });
  const context = vi.spyOn(HTMLCanvasElement.prototype, "getContext");
  context.mockReturnValue(pen as never);
  const blob = new Blob(["x"], { type: "image/png" });
  const toBlob = vi
    .spyOn(HTMLCanvasElement.prototype, "toBlob")
    .mockImplementation((done) => {
      done(blob);
    });
  HTMLImageElement.prototype.decode = () => Promise.resolve();
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 50, 20),
  );
  const createUrl = vi.fn(() => "blob:x");
  URL.createObjectURL = createUrl;
  URL.revokeObjectURL = vi.fn();
  const saved: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push(this.download);
  });
  await press("Bild");
  expect(saved).toEqual([expect.stringMatching(/-3d\.png$/)]);
  expect(createUrl).toHaveBeenCalledWith(blob);
  expect(texts).toContain("EG");
  toBlob.mockImplementation((done) => {
    done(null);
  });
  await press("Bild");
  expect(
    screen.getByText("Das Bild ließ sich nicht speichern."),
  ).toBeInTheDocument();
  expect(saved).toHaveLength(1);
});

it("[R-9] die Kamera folgt der Teilstrecke, bis man selbst dreht (#462)", async () => {
  await open();
  const { nodes, edges } = useTopology.getState().topology;
  useSettings.setState({ reduceMotion: false });
  const steps = edges.slice(0, 3).map((e) => ({
    label: "",
    text: "",
    nodes: e.ends.map((end) => end.node),
    edges: [e.id],
  }));
  const landed = () =>
    act(async () => {
      await new Promise((done) => setTimeout(done, 700));
    });
  const eye = () => shot.camera.getWorldPosition(new THREE.Vector3());
  const go = async (event: "start" | "next") => {
    act(() => {
      if (event === "start") useSim.getState().begin("Test", "x", steps);
      else useSim.getState().send("next");
    });
    await landed();
  };
  const first = eye();
  await go("start");
  const near = eye();
  expect(near.distanceTo(first)).toBeGreaterThan(100);
  for (const id of steps[0]?.nodes ?? []) {
    const at = nodes.find((n) => n.id === id)?.position;
    if (!at) throw new Error("Gerät fehlt");
    const { clientX, clientY } = onScreen(
      at.x + NODE_SIZE.width / 2,
      at.y + NODE_SIZE.height / 2,
    );
    expect(clientX).toBeGreaterThan(0);
    expect(clientX).toBeLessThan(W);
    expect(clientY).toBeGreaterThan(0);
    expect(clientY).toBeLessThan(H);
  }
  await press("Nach rechts drehen");
  await landed();
  const own = eye();
  await go("next");
  expect(eye().distanceTo(own)).toBeLessThan(1);
  await press("Übersicht");
  await landed();
  await go("next");
  const last = eye();
  expect(last.distanceTo(own)).toBeGreaterThan(100);
  act(() => {
    useSim.getState().close();
  });
  await landed();
  expect(eye().distanceTo(last)).toBeGreaterThan(100);
});

it("[R-12] die Sonne beleuchtet die ganze Szene (#460)", async () => {
  await open();
  const sun = shot.scene.children.find(
    (o) => o instanceof THREE.DirectionalLight,
  );
  const floor = shot.scene.children.find((o) => o instanceof THREE.Group);
  if (!sun || !floor) throw new Error("Licht oder Szene fehlt");
  const { camera } = sun.shadow;
  sun.shadow.updateMatrices(sun);
  const seen = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    ),
  );
  for (const o of floor.children.filter((c) => !c.userData["cable"]))
    expect(seen.containsPoint(o.getWorldPosition(new THREE.Vector3()))).toBe(
      true,
    );
});

describe("[R-10] Gebäude in der 3D-Ansicht bewegen", () => {
  const area = { x: 0, y: 0, w: 1200, h: 700 };
  const house: Topology = {
    ...emptyTopology(),
    zones: [
      { id: "h", kind: "gebaeude", label: "Haus A", tone: "neutral", area },
      {
        id: "eg",
        kind: "stockwerk",
        level: 0,
        tone: "neutral",
        area: { x: 100, y: 100, w: 1000, h: 500 },
      },
    ],
  };
  const place = () => useTopology.getState().topology.zones[0]?.place;
  const name = () => screen.getByRole("button", { name: "Gebäude: Haus A" });
  const drag = async (from: HTMLElement, canvas: HTMLElement, dx: number) => {
    const at = onScreen(600, 350);
    const to = { ...at, clientX: at.clientX + dx, pointerId: 1, buttons: 1 };
    fireEvent.pointerDown(from, { ...at, pointerId: 1, buttons: 1 });
    fireEvent.pointerMove(canvas, to);
    await frames();
    const during = place();
    fireEvent.pointerUp(canvas, to);
    await frames();
    return during;
  };

  it("Ziehen am gewählten Gebäude und an seinem Namen verschiebt es, ein Schritt je Zug", async () => {
    const canvas = await open(house);
    await press("Von oben");
    // Ohne Auswahl dreht das Ziehen nur die Ansicht
    await drag(canvas, canvas, 100);
    expect(place()).toBeUndefined();
    await press("Gebäude: Haus A");
    await press("Von oben");
    // Während des Ziehens ist nichts gespeichert
    expect(await drag(canvas, canvas, 100)).toBeUndefined();
    const first = place();
    expect(first?.dx).toBeGreaterThan(50);
    expect(Math.abs(first?.dy ?? 99)).toBeLessThanOrEqual(10);
    await drag(name(), canvas, 100);
    expect(place()?.dx).toBeGreaterThan(first?.dx ?? 0);
    act(() => {
      useTopology.getState().undo();
    });
    expect(place()).toEqual(first);
  });

  it("Pfeiltasten verschieben aus Sicht der Kamera, während der Simulation nicht", async () => {
    await open(house);
    await press("Gebäude: Haus A");
    await press("Von oben");
    fireEvent.keyDown(name(), { key: "ArrowRight" });
    fireEvent.keyDown(name(), { key: "ArrowUp", shiftKey: true });
    fireEvent.keyDown(name(), { key: "a" });
    expect(place()).toEqual({ dx: 20, dy: -100, turn: 0 });
    await press("Nach rechts drehen");
    await press("Nach rechts drehen");
    fireEvent.keyDown(name(), { key: "ArrowRight" });
    expect(place()).toEqual({ dx: 20, dy: -120, turn: 0 });
    act(() => {
      useSim
        .getState()
        .begin("Test", "x", [{ label: "", text: "", nodes: [], edges: [] }]);
    });
    expect(screen.queryByRole("slider", { name: /Drehen/ })).toBeNull();
    fireEvent.keyDown(name(), { key: "ArrowRight" });
    expect(place()?.dy).toBe(-120);
    act(() => {
      useSim.getState().close();
    });
  });

  it("[R-11] in ein anderes Gebäude gezogen rückt es daneben (#445)", async () => {
    const second = house.zones.map((z) => ({
      ...z,
      id: `${z.id}2`,
      ...(z.label && { label: "Haus B" }),
      area: { ...z.area, x: z.area.x + 2000 },
    }));
    const canvas = await open({ ...house, zones: [...house.zones, ...second] });
    await press("Gebäude: Haus A");
    await press("Von oben");
    const from = { ...onScreen(600, 350), pointerId: 1, buttons: 1 };
    const to = { ...from, clientX: onScreen(2100, 350).clientX };
    fireEvent.pointerDown(name(), from);
    fireEvent.pointerMove(canvas, to);
    await frames();
    expect(screen.getAllByText(/steht im Weg/)).toHaveLength(2);
    fireEvent.pointerUp(canvas, to);
    await frames();
    expect(screen.queryByText(/steht im Weg/)).toBeNull();
    const free = () => {
      const at = place();
      return (
        !!at && isFree(useTopology.getState().topology.zones, "h", at, 120)
      );
    };
    expect(free()).toBe(true);
    // Die Pfeiltaste schiebt es auch nicht hinein
    fireEvent.keyDown(name(), { key: "ArrowRight", shiftKey: true });
    expect(free()).toBe(true);
    act(() => {
      useTopology.getState().undo();
    });
    expect(free()).toBe(true);
  });
});

describe("[R-15] Häuser öffnen und schließen", () => {
  const device = () => screen.queryByRole("button", { name: /^PC: / });
  const one = (): Topology => {
    const base = emptyTopology();
    const house = (id: string, x: number): Topology["zones"] => [
      {
        id,
        kind: "gebaeude",
        label: `Haus ${id}`,
        tone: "neutral",
        area: { x, y: 0, w: 1200, h: 700 },
      },
      {
        id: `${id}-eg`,
        kind: "stockwerk",
        level: 0,
        tone: "neutral",
        area: { x: x + 100, y: 100, w: 1000, h: 500 },
      },
    ];
    return {
      ...base,
      zones: [...house("a", 0), ...house("b", 3000)],
      nodes: [
        { id: "pc", type: "pc", position: { x: 3500, y: 300 }, fault: false },
      ],
    };
  };

  it("anfangs sind alle Häuser geschlossen, ein Klick auf Wand oder Dach öffnet und schließt", async () => {
    const both = one();
    both.nodes.push({
      id: "nas",
      type: "switch",
      position: { x: 500, y: 300 },
      fault: false,
    });
    const canvas = await open(both);
    expect(device()).toBeNull();
    expect(screen.queryByRole("button", { name: /^Switch: / })).toBeNull();
    tap(canvas, 3600, 350);
    await frames();
    expect(device()).toBeInTheDocument();
    expect(useUi.getState().selection).toEqual({ kind: "zone", id: "b" });
    await press("Schließen");
    expect(device()).toBeNull();
    await press("Öffnen");
    expect(device()).toBeInTheDocument();
  });

  it("Gewähltes und Geräte der Simulation öffnen ihr Haus", async () => {
    await open(one());
    expect(device()).toBeNull();
    act(() => {
      useUi.getState().select({ kind: "node", id: "pc" });
    });
    await frames();
    expect(device()).toBeInTheDocument();
    act(() => {
      useUi.getState().select(undefined);
    });
    await frames();
    expect(device()).toBeNull();
    act(() => {
      useSim
        .getState()
        .begin("Test", "pc", [
          { label: "", text: "", nodes: ["pc"], edges: [] },
        ]);
    });
    await frames();
    expect(device()).toBeInTheDocument();
    act(() => {
      useSim.getState().close();
    });
  });

  it("die Stockwerke gleiten an ihren Platz, bei reduzierter Bewegung nicht", async () => {
    useSettings.setState({ reduceMotion: false });
    const canvas = await open();
    const top = () => {
      let y = 0;
      shot.scene.traverse((o) => {
        if (o.userData["floor"]) y = Math.max(y, o.position.y);
      });
      return y;
    };
    const low = top();
    enter(canvas);
    await act(() => new Promise((done) => setTimeout(done, 80)));
    const middle = top();
    await act(() => new Promise((done) => setTimeout(done, 700)));
    expect(middle).toBeLessThan(top());
    expect(top()).toBeGreaterThan(low);
  });
});

it("nach dem Schließen wird nicht mehr gezeichnet (#627)", async () => {
  await open();
  fireEvent.click(screen.getByRole("button", { name: "Zum Plan" }));
  shot.blank = true;
  await frames();
  expect(shot.blank).toBe(true);
});

it("[R-18] die Umgebung steht auch beim Planen, „Ohne“ schaltet sie ab (#564)", async () => {
  await open();
  const plants = () => {
    let n = 0;
    shot.scene.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) n++;
    });
    return n;
  };
  expect(plants()).toBeGreaterThan(0);
  act(() => {
    useTopology.getState().setEnvironment("ohne");
  });
  await frames();
  expect(plants()).toBe(0);
});

it("[R-23] Menschen und Autos bewegen sich, ohne neue Schatten, bei reduzierter Bewegung oder ohne Grafikkarte stehen sie (#567)", async () => {
  /** Lage der ersten Exemplare jeder Form, Pflanzen bewegen sich nicht. */
  const places = () => {
    const list: number[] = [];
    shot.scene.traverse((o) => {
      if (o instanceof THREE.InstancedMesh && !o.frustumCulled)
        list.push(...Array.from(o.instanceMatrix.array.slice(0, 16)));
    });
    return list;
  };
  const wait = () =>
    act(async () => {
      await new Promise((done) => setTimeout(done, 250));
    });
  await open();
  const still = places();
  expect(still.length).toBeGreaterThan(0);
  await wait();
  expect(places()).toEqual(still);
  act(() => {
    useSettings.setState({ reduceMotion: false });
  });
  // Erst danach ist die Umgebung ausgewachsen
  await act(async () => {
    await new Promise((done) => setTimeout(done, 900));
  });
  const { shadows } = shot;
  const before = places();
  await wait();
  expect(places()).not.toEqual(before);
  expect(shot.shadows).toBe(shadows);
  act(() => {
    useSettings.setState({ reduceMotion: true });
  });
  shot.card = "Google SwiftShader";
  act(() => {
    useSettings.setState({ reduceMotion: false });
  });
  const stopped = places();
  await wait();
  shot.card = "NVIDIA";
  expect(places()).toEqual(stopped);
});

describe("[R-19] Figuren im Szenario", () => {
  const klinikum = loadCatalog().presets.find((p) => p.id === "klinikum");
  const chapters = klinikum?.topology.scenarios?.[0]?.chapters ?? [];
  /** Köpfe: Nur Figuren haben Haare. */
  const figures = () => {
    let count = 0;
    shot.scene.traverse((o) => {
      if (
        o instanceof THREE.Mesh &&
        // Menschen der Umgebung sind Exemplare einer Form (R-23)
        !(o instanceof THREE.InstancedMesh) &&
        o.material instanceof THREE.MeshLambertMaterial &&
        o.material.color.getHex() === 0x4b3626
      )
        count++;
    });
    return count;
  };
  afterEach(() => {
    act(() => {
      useScenario.getState().stop();
    });
  });

  it("stehen bei reduzierter Bewegung sofort da und verschwinden am Ende", async () => {
    await open(klinikum?.topology);
    expect(figures()).toBe(0);
    act(() => {
      useScenario.getState().start(chapters, 2);
    });
    await frames();
    expect(figures()).toBeGreaterThan(0);
    act(() => {
      useScenario.getState().stop();
    });
    await frames();
    expect(figures()).toBe(0);
  });

  it("ein Kapitel ohne Figur meldet keinen Fehler (#627)", async () => {
    const error = vi.spyOn(console, "error");
    await open(klinikum?.topology);
    act(() => {
      useScenario.getState().start(
        chapters.filter((c) => c.id === "versicherung"),
        0,
      );
    });
    await frames();
    expect(error).not.toHaveBeenCalled();
  });

  it("[S-6] für den Hubschrauber bleibt das Haus zu, danach öffnet es sich (#568)", async () => {
    await open(klinikum?.topology);
    const story = [
      { id: "h", kind: "hubschrauber" as const },
      ...chapters.slice(1),
    ];
    const pc = () => screen.queryAllByRole("button", { name: /^PC: / });
    act(() => {
      useScenario.getState().start(story, 0);
    });
    await frames();
    expect(pc()).toHaveLength(0);
    act(() => {
      useScenario.getState().next();
    });
    await frames();
    expect(pc().length).toBeGreaterThan(0);
  });

  it("die Kamera folgt dem Weg, bis jemand selbst dreht", async () => {
    useSettings.setState({ reduceMotion: false });
    await open(klinikum?.topology);
    const before = view().at;
    act(() => {
      useScenario.getState().start(chapters, 0);
    });
    await act(async () => {
      await new Promise((done) => setTimeout(done, 700));
    });
    expect(view().at.distanceTo(before)).toBeGreaterThan(100);
    // Namen anderer Geräte verdecken die Figuren nicht
    expect(screen.queryByRole("button", { name: /Switch/ })).toBeNull();
  });
});

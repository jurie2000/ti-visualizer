import { ReactFlowProvider } from "@xyflow/react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import * as THREE from "three";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { spaceGap, spaceOf } from "../../engine/space";
import { loadCatalog, type Topology } from "../../schema";
import { DEFAULT_VIEW, useSettings, useTopology, useUi } from "../../store";
import { ToastProvider } from "../../ui/Toast";
import { Canvas } from "../Canvas";

/** Letztes Bild: jsdom hat kein WebGL, der Ersatz merkt sich Szene und Kamera. */
const shot = vi.hoisted(
  () => ({}) as { scene: THREE.Scene; camera: THREE.Camera },
);
vi.mock("three", async (original) => ({
  ...(await original<typeof THREE>()),
  WebGLRenderer: class {
    domElement: HTMLCanvasElement;
    constructor({ canvas }: { canvas: HTMLCanvasElement }) {
      this.domElement = canvas;
    }
    setPixelRatio() {}
    setSize() {}
    dispose() {}
    render(scene: THREE.Scene, camera: THREE.Camera) {
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      Object.assign(shot, { scene, camera });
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
  HTMLCanvasElement.prototype.setPointerCapture = () => undefined;
  HTMLCanvasElement.prototype.releasePointerCapture = () => undefined;
  useSettings.setState({ mode: "advanced", reduceMotion: true });
  useUi.setState({
    selection: undefined,
    view: { ...DEFAULT_VIEW, space: true },
  });
  const haus = loadCatalog().presets.find((p) => p.id === "krankenhaus");
  if (haus) useTopology.getState().reset(haus.topology);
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
const press = async (name: string) => {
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

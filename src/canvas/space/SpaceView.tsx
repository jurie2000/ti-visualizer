import { Panel } from "@xyflow/react";
import {
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { spaceGap, spaceOf, weightsOf } from "../../engine/space";
import { useCatalog, useSettings, useShownTopology, useUi } from "../../store";
import { Button } from "../../ui/Button";
import { NODE_SIZE } from "../deviceStyle";
import { buildSpace, SLAB } from "./build";
import { buildCables, cableRoutes } from "./cables";
import "./space.css";

/** Blick beim Öffnen und bei „Übersicht“: schräg von vorn oben. */
const VIEW = { around: 0.45, down: 0.95 };
const FLY_MS = 450;

interface Stage {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  draw: () => void;
}

/** Bühne mit Kamera, Licht und Steuerung; zeichnet nur bei Änderungen. `undefined` ohne WebGL. */
function createStage(canvas: HTMLCanvasElement): Stage | undefined {
  let gl: THREE.WebGLRenderer;
  try {
    gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return undefined;
  }
  gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(-3, 9, 5);
  scene.add(sun, new THREE.AmbientLight(0xffffff, 2));
  const camera = new THREE.PerspectiveCamera(28, 1, 20, 60_000);
  const controls = new OrbitControls(camera, canvas);
  // Nicht unter den Boden schauen
  controls.maxPolarAngle = 1.35;
  controls.minDistance = 300;
  controls.maxDistance = 30_000;
  let asked = 0;
  const draw = () => {
    cancelAnimationFrame(asked);
    asked = requestAnimationFrame(() => {
      gl.render(scene, camera);
    });
  };
  controls.addEventListener("change", draw);
  return { gl, scene, camera, controls, draw };
}

/** Runder Knopf der Leiste mit Namen als Tooltip. */
function Round({
  name,
  Icon,
  disabled,
  onClick,
}: {
  name: string;
  Icon: LucideIcon;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      className="tiv-zoom__round"
      aria-label={name}
      title={name}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size={16} aria-hidden="true" />
    </Button>
  );
}

/** Räumliche Ansicht (R-1): drehbare Szene über der Fläche, nur Darstellung. */
export default function SpaceView() {
  const topology = useShownTopology();
  const catalog = useCatalog((s) => s.catalog);
  const theme = useSettings((s) => s.theme);
  const reduceMotion = useSettings((s) => s.reduceMotion);
  const {
    floor,
    floorGap,
    zones: showZones,
    edges: showEdges,
  } = useUi((s) => s.view);
  const gap = floorGap ?? spaceGap(topology.zones);
  const at = useMemo(() => spaceOf(topology.zones, gap), [topology.zones, gap]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage>(undefined);
  const built = useRef<THREE.Group>(undefined);
  const [failed, setFailed] = useState(false);

  // Deckkraft nach gewähltem Gebäude oder Stockwerk (R-5)
  const weight = useMemo(
    () => weightsOf(topology, floor, NODE_SIZE),
    [topology, floor],
  );

  /** Fliegt die Kamera um das Ziel; ohne Angabe bleibt der jeweilige Wert. */
  const flight = useRef(0);
  const fly = useCallback(
    (to: {
      around?: number;
      down?: number;
      distance?: number;
      target?: THREE.Vector3;
    }) => {
      const s = stage.current;
      if (!s) return;
      const { camera, controls } = s;
      const from = new THREE.Spherical().setFromVector3(
        camera.position.clone().sub(controls.target),
      );
      const start = controls.target.clone();
      const target = to.target ?? start;
      const turn = (to.around ?? from.theta) - from.theta;
      // Auf dem kürzeren Weg herum
      const around = Math.atan2(Math.sin(turn), Math.cos(turn));
      const begun = performance.now();
      cancelAnimationFrame(flight.current);
      const step = () => {
        const p = reduceMotion
          ? 1
          : Math.min((performance.now() - begun) / FLY_MS, 1);
        const k = 1 - (1 - p) ** 3;
        controls.target.lerpVectors(start, target, k);
        camera.position
          .setFromSpherical(
            new THREE.Spherical(
              THREE.MathUtils.lerp(from.radius, to.distance ?? from.radius, k),
              THREE.MathUtils.lerp(from.phi, to.down ?? from.phi, k),
              from.theta + around * k,
            ),
          )
          .add(controls.target);
        controls.update();
        s.draw();
        if (p < 1) flight.current = requestAnimationFrame(step);
      };
      step();
    },
    [reduceMotion],
  );

  /** Alles Kräftige einpassen. */
  const overview = useCallback(
    (view: { around?: number; down?: number } = {}) => {
      const s = stage.current;
      if (!s || !built.current) return;
      const box = new THREE.Box3();
      for (const o of built.current.children)
        if (weight(String(o.userData["id"])) === 1) box.expandByObject(o);
      if (box.isEmpty()) return;
      const ball = box.getBoundingSphere(new THREE.Sphere());
      const half = THREE.MathUtils.degToRad(s.camera.fov / 2);
      const narrow = Math.min(1, s.camera.aspect);
      const { theta, phi } = new THREE.Spherical().setFromVector3(
        s.camera.position.clone().sub(s.controls.target),
      );
      fly({
        around: theta,
        // Aus flachem Winkel verdecken die Räume einander
        down: Math.min(phi, VIEW.down),
        ...view,
        target: ball.center,
        distance: Math.max(900, (ball.radius * 1.05) / Math.sin(half) / narrow),
      });
    },
    [fly, weight],
  );

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const s = createStage(el);
    if (!s) {
      setFailed(true);
      return;
    }
    stage.current = s;
    s.camera.position.setFromSpherical(
      new THREE.Spherical(5000, VIEW.down, VIEW.around),
    );
    const stopFlight = () => {
      cancelAnimationFrame(flight.current);
    };
    s.controls.addEventListener("start", stopFlight);
    const size = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      s.gl.setSize(w, h, false);
      s.camera.aspect = w / h;
      s.camera.updateProjectionMatrix();
      s.draw();
    });
    size.observe(el);
    return () => {
      stopFlight();
      size.disconnect();
      s.controls.dispose();
      s.gl.dispose();
      stage.current = undefined;
    };
  }, []);

  useEffect(() => {
    const s = stage.current;
    if (!s) return;
    const group = buildSpace({
      topology: showZones ? topology : { ...topology, zones: [] },
      at,
      category: (type) =>
        catalog.deviceTypes.find((d) => d.id === type)?.category ?? "",
      weight,
    });
    if (showEdges)
      group.add(
        ...buildCables(cableRoutes(topology, catalog, at), weight).children,
      );
    built.current = group;
    // Bodenraster auf Höhe der Erdgeschosse, darunter liegen die Untergeschosse
    const line = new THREE.Color(
      getComputedStyle(document.documentElement)
        .getPropertyValue("--color-neutral-400")
        .trim(),
    );
    const grid = new THREE.GridHelper(12_000, 60, line, line);
    grid.material.transparent = true;
    grid.material.opacity = 0.35;
    grid.position.set(2000, -SLAB - 2, 1000);
    s.scene.add(group, grid);
    s.draw();
    return () => {
      s.scene.remove(group, grid);
      grid.dispose();
      group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const mesh = o as THREE.Mesh;
        mesh.geometry.dispose();
        for (const m of [mesh.material].flat()) m.dispose();
      });
    };
  }, [topology, catalog, at, weight, showZones, showEdges, theme]);

  // Beim Öffnen und beim Wechsel von Gebäude oder Stockwerk einpassen, die Blickrichtung bleibt
  useEffect(() => {
    overview();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nicht bei jeder Änderung der Topologie
  }, [floor]);

  const angle = () => stage.current?.controls.getAzimuthalAngle() ?? 0;
  const nearer = (factor: number) => {
    const s = stage.current;
    if (!s) return;
    const now = s.controls.getDistance();
    fly({ distance: THREE.MathUtils.clamp(now * factor, 300, 30_000) });
  };
  return (
    <>
      <div className="tiv-space">
        {failed ? (
          <p className="tiv-space__note" role="status">
            Die 3D-Ansicht braucht WebGL. Dieser Browser stellt es nicht bereit.
          </p>
        ) : (
          <canvas
            ref={canvas}
            role="img"
            aria-label={`3D-Ansicht: ${topology.name || "Topologie"}`}
          />
        )}
      </div>
      <Panel position="bottom-left" className="tiv-zoom">
        <div role="group" aria-label="3D-Ansicht" className="tiv-zoom__bar">
          <Round
            name="Nach links drehen"
            Icon={RotateCcw}
            disabled={failed}
            onClick={() => {
              fly({ around: angle() - Math.PI / 4 });
            }}
          />
          <Round
            name="Nach rechts drehen"
            Icon={RotateCw}
            disabled={failed}
            onClick={() => {
              fly({ around: angle() + Math.PI / 4 });
            }}
          />
          <Round
            name="Verkleinern"
            Icon={Minus}
            disabled={failed}
            onClick={() => {
              nearer(1.25);
            }}
          />
          <Round
            name="Vergrößern"
            Icon={Plus}
            disabled={failed}
            onClick={() => {
              nearer(0.8);
            }}
          />
          <Button
            className="tiv-zoom__fit"
            disabled={failed}
            onClick={() => {
              overview(VIEW);
            }}
          >
            Übersicht
          </Button>
          <Button
            className="tiv-zoom__fit"
            disabled={failed}
            onClick={() => {
              overview({ around: 0, down: 0.01 });
            }}
          >
            Von oben
          </Button>
          <Button
            className="tiv-zoom__fit"
            onClick={() => {
              useUi.getState().setView({ space: false });
            }}
          >
            Zum Plan
          </Button>
        </div>
      </Panel>
    </>
  );
}

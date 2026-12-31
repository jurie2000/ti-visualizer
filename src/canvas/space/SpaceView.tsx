import { Panel } from "@xyflow/react";
import {
  AlertTriangle,
  ImageDown,
  Clapperboard,
  Maximize,
  Minus,
  Move3d,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  type LucideIcon,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { availableActions } from "../../engine/actions";
import type { BoundStep } from "../../engine/simulation";
import {
  freePlace,
  isFree,
  rotate,
  spaceGap,
  spaceOf,
  weightsOf,
  type Spot,
} from "../../engine/space";
import { centreOf, hasHelipad } from "../../engine/houses";
import { printOf, wayOf } from "../../engine/street";
import { containedNodes, containedZones, holds } from "../../engine/zones";
import type { Place, Point } from "../../schema";
import {
  download,
  suggestFileName,
  useCatalog,
  useSettings,
  simLocked,
  useShownTopology,
  useSim,
  useScenario,
  useTopology,
  useUi,
  wayShare,
} from "../../store";
import { Button } from "../../ui/Button";
import { useToast } from "../../ui/Toast";
import { ACCESS_SIZE, NODE_SIZE } from "../../engine/sizes";
import type { MenuEntry } from "../ContextMenu";
import { ViewFitButton } from "../ZoomBar";
import { BarUndo } from "../UndoTools";
import { AT_PLAN, BuildingBar } from "./BuildingBar";
import { buildSpace, WALL } from "./build";
import { buildCables, cableRoutes } from "./cables";
import { fitBoxes, freeArea } from "./frame";
import { buildGround } from "./ground";
import { DEVICE } from "./devices";
import { isPicked, labelsOf, placeLabels } from "./labels";
import { glow, mark } from "./mark";
import { pictureOf } from "./picture";
import type { Priority } from "./life";
import type { SceneryModel } from "./roads";
import { buildScenery } from "./scenery";
import { buildShell } from "./shell";
import { roadOf, siteOf } from "./site";
import { SpacePacket } from "./SpacePacket";
import { figureOf, staffOf } from "./figures";
import { goalOf, landingOf, pathsOf, poseOf, walksOf } from "./story";
import "./space.css";
import { deviceOf } from "../../engine/devices";

/** Blick beim Öffnen und bei „Übersicht“: schräg von vorn oben. */
const VIEW = { around: 0.45, down: 0.95 };
const FLY_MS = 450;
const GROW_MS = 700;
/** Menschen und Autos bewegen sich mit höchstens 30 Bildern je Sekunde (R-23). */
const LIFE_MS = 32;
/** Braucht ein Bild im Schnitt länger, fehlt die Grafikleistung und alle bleiben stehen (R-23). */
const TOO_SLOW_MS = 125;
/** Darunter läuft es flüssig, auch wenn der Browser im Stromsparmodus nur 30 Bilder zeigt. */
const SLOW_MS = 50;
/** Räume, in denen Verwaltung statt Pflege sitzt. */
const OFFICE = /verwaltung|anmeldung|empfang|patientenaufnahme/i;

interface Stage {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  sun: THREE.DirectionalLight;
  /** Zeichnet im nächsten Bild. */
  draw: () => void;
  /** Zeichnet sofort. */
  paint: () => void;
  /** Läuft nach jedem gezeichneten Bild. */
  drawn: () => void;
  /** Läuft vor jedem Bild, wenn die Kamera schon steht. */
  before: () => void;
  /** Zeitpunkt des letzten ganzen Bilds. */
  painted: number;
  /** Die Kamera wird gerade gezogen. */
  held?: boolean;
  /** Die Wände haben sich bewegt, der Schatten ist noch alt. */
  staleShadow?: boolean;
}

/** Rückt die Mitte des Bilds um `x` und `y` Pixel, etwa in die Mitte der freien Fläche. */
const frame = ({ camera, gl }: Stage, { x, y }: { x: number; y: number }) => {
  const { clientWidth: w, clientHeight: h } = gl.domElement;
  camera.setViewOffset(w, h, -x, -y, w, h);
};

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
  gl.shadowMap.enabled = true;
  // Schatten ändern sich nur mit der Szene, Drehen und Zoomen kostet so nichts (R-12)
  gl.shadowMap.autoUpdate = false;
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.intensity = 0.55;
  sun.shadow.normalBias = 4;
  // Himmel hell, Boden etwas dunkler: Flächen ohne Sonne behalten Form
  const sky = new THREE.HemisphereLight(0xffffff, 0xb8b0a6, 2);
  scene.add(sun, sun.target, sky);
  const camera = new THREE.PerspectiveCamera(28, 1, 20, 60_000);
  const controls = new OrbitControls(camera, canvas);
  // Nicht unter den Boden schauen
  controls.maxPolarAngle = 1.35;
  controls.minDistance = 300;
  controls.maxDistance = 30_000;
  let asked = 0;
  const stage: Stage = {
    gl,
    scene,
    camera,
    controls,
    sun,
    draw: () => {
      cancelAnimationFrame(asked);
      asked = requestAnimationFrame(stage.paint);
    },
    paint: () => {
      cancelAnimationFrame(asked);
      stage.before();
      gl.render(scene, camera);
      stage.drawn();
      stage.painted = performance.now();
    },
    painted: 0,
    drawn: () => undefined,
    before: () => undefined,
  };
  controls.addEventListener("change", stage.draw);
  return stage;
}

/** Rechnet der Prozessor die Bilder, fehlt die Leistung für ständige Bewegung (R-23). */
const withoutGraphicsCard = (gl: THREE.WebGLRenderer) => {
  const context = gl.getContext();
  const info = context.getExtension("WEBGL_debug_renderer_info");
  return (
    !!info &&
    /swiftshader|llvmpipe|basic render/i.test(
      String(context.getParameter(info.UNMASKED_RENDERER_WEBGL)),
    )
  );
};

/** Richtet die Sonne auf die Szene aus und zeichnet die Schatten neu. */
function shade({ gl, sun }: Stage, { center, radius }: THREE.Sphere) {
  const { camera } = sun.shadow;
  sun.target.position.copy(center);
  sun.position
    .set(-3, 9, 5)
    .setLength(radius * 2)
    .add(center);
  camera.left = camera.bottom = -radius;
  camera.right = camera.top = radius;
  camera.near = radius / 2;
  camera.far = radius * 4;
  camera.updateProjectionMatrix();
  gl.shadowMap.needsUpdate = true;
}

/** Gibt Formen und Materialien frei. */
function dispose(...roots: THREE.Group[]) {
  for (const root of roots)
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const mesh = o as THREE.Mesh;
      mesh.geometry.dispose();
      if (o instanceof THREE.InstancedMesh)
        (o as THREE.InstancedMesh).dispose();
      for (const m of [mesh.material].flat()) {
        if (m instanceof THREE.MeshLambertMaterial) m.map?.dispose();
        m.dispose();
      }
    });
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
export default function SpaceView({
  onMenu,
  viewOnly,
  lit,
  hop,
  onHop,
}: {
  /** Aktueller Schritt der Simulation (R-9), `hop` die Teilstrecke des Pakets. */
  lit: BoundStep | undefined;
  hop: number;
  onHop: (hop: number) => void;
  /** Kontextmenü eines Geräts oder Kabels, mit `house` das eines Hauses. */
  onMenu: (id: string, x: number, y: number, house?: MenuEntry) => void;
  /** Nur ansehen (H-1): Häuser öffnen und die Kamera führen, sonst nichts. */
  viewOnly: boolean;
}) {
  const stored = useShownTopology();
  // Platz eines Gebäudes während des Ziehens, erst das Loslassen schreibt (R-10)
  const [draft, setDraft] = useState<{ id: string; place: Place }>();
  const topology = useMemo(
    () =>
      draft
        ? {
            ...stored,
            zones: stored.zones.map((z) =>
              z.id === draft.id ? { ...z, place: draft.place } : z,
            ),
          }
        : stored,
    [stored, draft],
  );
  const locked = useSim((s) => simLocked(s.sim));
  const catalog = useCatalog((s) => s.catalog);
  const theme = useSettings((s) => s.theme);
  const reduceMotion =
    useSettings((s) => s.reduceMotion) ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const {
    floor,
    floorGap,
    zones: showZones,
    edges: showEdges,
  } = useUi((s) => s.view);
  const selection = useUi((s) => s.selection);
  const usual = spaceGap(topology.zones);
  const gap = floorGap ?? usual;
  // Ohne Zonen gibt es auch keine Häuser
  const plan = useMemo(
    () => (showZones ? topology : { ...topology, zones: [] }),
    [topology, showZones],
  );
  const site = useMemo(() => siteOf(plan, catalog), [plan, catalog]);
  // Straße und Umgebung folgen erst dem Loslassen eines Hauses (R-16)
  const settled = useMemo(
    () => siteOf(showZones ? stored : { ...stored, zones: [] }, catalog),
    [stored, catalog, showZones],
  );
  const street = useMemo(
    () => roadOf(settled, stored.zones),
    [settled, stored],
  );
  const environment = stored.environment ?? "ort";
  const steps = useSim((s) => s.steps);
  const run = useScenario((s) => s.run);
  const aim = useUi((s) => s.aim);
  const onWay = run?.phase === "weg";
  const goal = run?.chapters[run.at]?.node;
  const story = run?.phase !== "ende" ? run?.chapters : undefined;
  const pads = useMemo(
    () => site.houses.filter((h) => hasHelipad(h, site.facilities.get(h.id))),
    [site],
  );
  // Ohne Dach gäbe es keinen Landeplatz, das Haus öffnet sich danach (S-6)
  const landing =
    run && story?.[run.at]?.kind === "hubschrauber" && !floor
      ? landingOf(pads, site.homes.get(goalOf(story, run.at) ?? ""))?.id
      : undefined;
  // Von Hand geöffnete Häuser, anfangs sind alle geschlossen (R-15)
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const closedIds = site.houses
    .filter(({ id }) => {
      if (id === landing) return true;
      if (floor || toggled[id]) return false;
      const inside = (el: string | undefined) =>
        el !== undefined && site.homes.get(el) === id;
      // Gewähltes und alle Geräte der Simulation bleiben sichtbar
      return (
        ![...topology.zones, ...topology.nodes].some(
          (el) => isPicked(selection, el.id) && inside(el.id),
        ) &&
        !steps.some((s) => s.nodes.some(inside) || inside(s.anchor)) &&
        !(aim?.waiting && aim.nodes.some(inside)) &&
        !story?.some((c) => inside(c.node ?? c.room))
      );
    })
    .map((h) => h.id)
    .join(" ");
  const closed = useMemo(
    () => new Set(closedIds.split(" ").filter(Boolean)),
    [closedIds],
  );
  const at = useMemo(
    () => spaceOf(topology.zones, gap, closed),
    [topology.zones, gap, closed],
  );
  // Mit dem Abstand der Stockwerke wachsen die Wände, sonst gingen die Räume darin unter (R-2)
  const wallOf = useCallback(
    (id: string) => {
      const house = site.houses.find(
        (h) => h.id === (site.homes.get(id) ?? id),
      );
      return house && house.floors.length > 1
        ? WALL + Math.max(gap - usual, 0) * 0.75
        : WALL;
    },
    [site, gap, usual],
  );
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage>(undefined);
  const built = useRef<THREE.Group>(undefined);
  const shell = useRef<ReturnType<typeof buildShell>>(undefined);
  /** Lage vor dem letzten Umbau, Ausgangspunkt der Bewegung beim Öffnen. */
  const lastAt = useRef<(p: Point) => Spot>(undefined);
  const [failed, setFailed] = useState(false);

  // Deckkraft nach gewähltem Gebäude oder Stockwerk (R-5)
  const chosen = useMemo(
    () => weightsOf(topology, floor, NODE_SIZE),
    [topology, floor],
  );
  const inStep = useCallback(
    (id: string) => !!lit?.nodes.includes(id) || lit?.anchor === id,
    [lit],
  );
  // Geräte des aktuellen Schritts bleiben auch außerhalb des Gewählten kräftig (R-9)
  const weight = useCallback(
    (id: string) => {
      const w = chosen(id);
      return w > 0 && inStep(id) ? 1 : w;
    },
    [chosen, inStep],
  );
  /** Was in einem geschlossenen Haus steht, fehlt in der Szene. */
  const seen = useCallback(
    (id: string) => (closed.has(site.homes.get(id) ?? "") ? 0 : weight(id)),
    [closed, site, weight],
  );
  const labels = useMemo(
    () =>
      labelsOf(
        topology,
        catalog,
        at,
        seen,
        showZones,
        (id) => site.facilities.get(id),
        site.services,
        wallOf,
      ).filter(
        // Unterwegs zählt die Figur, die Namen der Geräte verdecken sie (R-19)
        ({ id, kind }) => !onWay || kind !== "node" || id === goal,
      ),
    [topology, catalog, at, seen, showZones, site, wallOf, onWay, goal],
  );
  const routes = useMemo(
    () => cableRoutes(topology, catalog, at),
    [topology, catalog, at],
  );
  /** Geräte, an denen sich jetzt etwas abspielen lässt (R-8). */
  const ready = useMemo(
    () =>
      new Set(
        locked || viewOnly
          ? []
          : stored.nodes
              .filter((n) =>
                availableActions(n, stored, catalog).some((a) => a.enabled),
              )
              .map((n) => n.id),
      ),
    [stored, catalog, locked, viewOnly],
  );
  /** Gerät, Kabel oder geschlossenes Haus unter dem Mauszeiger (R-8). */
  const [over, setOver] = useState<string>();
  const [tools, setTools] = useState(false);
  const packet = useRef<{ el: HTMLElement; at: THREE.Vector3 }>(undefined);
  const placePacket = useCallback(() => {
    const s = stage.current;
    if (!s || !packet.current) return;
    const { el, at } = packet.current;
    const p = at.clone().project(s.camera);
    const { clientWidth: w, clientHeight: h } = s.gl.domElement;
    el.style.transform = `translate(${String(((p.x + 1) / 2) * w - 15)}px, ${String(((1 - p.y) / 2) * h - 15)}px)`;
  }, []);
  const movePacket = useCallback(
    (el: HTMLElement | null, to?: THREE.Vector3) => {
      packet.current = el && to ? { el, at: to } : undefined;
      placePacket();
    },
    [placePacket],
  );
  const names = useRef(new Map<string, HTMLElement>());

  const picked = topology.zones.find(
    (z) => z.kind === "gebaeude" && isPicked(selection, z.id),
  );
  /** Gewähltes Gebäude, solange es sich bewegen lässt. */
  const building = locked ? undefined : picked;
  const own = useMemo(
    () =>
      new Set(
        picked && [
          ...containedZones(picked, topology.zones).map((z) => z.id),
          ...containedNodes(picked, topology.nodes, NODE_SIZE).map((n) => n.id),
        ],
      ),
    [picked, topology],
  );
  const place = (to: Place) => {
    setDraft(undefined);
    if (!building) return;
    const free = freePlace(stored.zones, building.id, to, ACCESS_SIZE);
    const { dx, dy, turn } =
      stored.zones.find((z) => z.id === building.id)?.place ?? AT_PLAN;
    // Zurück an den alten Platz gerückt ist kein Schritt
    if (dx !== free.dx || dy !== free.dy || turn !== free.turn)
      useTopology.getState().setZone(building.id, { place: free });
  };
  /** Die Vorschau steht in einem anderen Gebäude (R-11). */
  const clash = useMemo(
    () => !!draft && !isFree(stored.zones, draft.id, draft.place, ACCESS_SIZE),
    [stored, draft],
  );
  const preview = (to: Place) => {
    if (building) setDraft({ id: building.id, place: to });
  };
  const angle = () => stage.current?.controls.getAzimuthalAngle() ?? 0;
  /** Verschiebt per Pfeiltaste, aus Sicht der Kamera auf Viertel gerundet. */
  const nudge = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 100 : 20;
    const by = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    }[e.key];
    if (!by || !building) return;
    e.preventDefault();
    const quarter = Math.PI / 2;
    const d = rotate(by, -Math.round(angle() / quarter) * quarter);
    const now = building.place ?? AT_PLAN;
    place({
      ...now,
      dx: Math.round(now.dx + d.x),
      dy: Math.round(now.dy + d.y),
    });
  };

  const pick = (id: string | undefined) => {
    if (viewOnly) return;
    const kind = topology.nodes.some((n) => n.id === id)
      ? "node"
      : topology.edges.some((e) => e.id === id)
        ? "edge"
        : "zone";
    useUi.getState().select(id ? { kind, id } : undefined);
  };
  const rayOf = (e: MouseEvent, camera: THREE.Camera) => {
    const box = e.currentTarget.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    // Kabel sind schmal: etwas Spielraum in Pixeln
    ray.params.Line2 = { threshold: 6 };
    ray.setFromCamera(
      new THREE.Vector2(
        ((e.clientX - box.left) / box.width) * 2 - 1,
        1 - ((e.clientY - box.top) / box.height) * 2,
      ),
      camera,
    );
    return ray;
  };
  /** Sichtbares Gerät bis 18 Pixel neben dem Zeiger, kleine Geräte träfe man sonst schwer. */
  const nearby = (e: MouseEvent, camera: THREE.Camera, reach: number) => {
    const box = e.currentTarget.getBoundingClientRect();
    let best = 18;
    let id: string | undefined;
    for (const { id: own, kind, anchors } of labels) {
      const [anchor] = anchors;
      if (kind !== "node" || !anchor) continue;
      const at = anchor.clone().setY(anchor.y - 14 - DEVICE.h / 2);
      // Was hinter Wand oder Boden steht, zählt nicht
      if (camera.position.distanceTo(at) > reach + 150) continue;
      const p = at.project(camera);
      const away = Math.hypot(
        box.left + ((p.x + 1) / 2) * box.width - e.clientX,
        box.top + ((1 - p.y) / 2) * box.height - e.clientY,
      );
      if (away >= best) continue;
      best = away;
      id = own;
    }
    return id;
  };
  /** Element unter dem Mauszeiger und die getroffene Stelle. */
  const hitOf = (e: MouseEvent) => {
    const s = stage.current;
    if (!s || !built.current) return undefined;
    const walls = shell.current?.group.children.filter((o) => o.visible) ?? [];
    const found = rayOf(e, s.camera).intersectObjects([
      built.current,
      ...walls,
    ])[0];
    const id = found && String(found.object.userData["id"]);
    const near = topology.nodes.some((n) => n.id === id)
      ? undefined
      : nearby(e, s.camera, found?.distance ?? Infinity);
    if (near) return { id: near, point: found?.point, wall: false };
    return (
      found && {
        id: String(id),
        point: found.point,
        wall: walls.includes(found.object),
      }
    );
  };
  /** Öffnet oder schließt ein Haus (R-15). */
  const toggle = (id: string) => {
    const open = closed.has(id);
    setToggled((t) => ({ ...t, [id]: open }));
    pick(topology.zones.find((z) => z.id === id && z.kind === "gebaeude")?.id);
  };
  /** Menü an der Stelle: Räume und Stockwerke gehören zum Haus, entfernt wird nur im Plan. */
  const menuFor = (id: string, x: number, y: number) => {
    if (viewOnly) return;
    if (
      topology.nodes.some((n) => n.id === id) ||
      topology.edges.some((e) => e.id === id)
    ) {
      onMenu(id, x, y);
      return;
    }
    const house = site.houses.find((h) => h.id === (site.homes.get(id) ?? id));
    if (!house || floor || locked) return;
    onMenu(house.id, x, y, {
      id: "house",
      label: closed.has(house.id) ? "Haus öffnen" : "Haus schließen",
      onSelect: () => {
        toggle(house.id);
      },
    });
  };
  // Auf dem Mac meldet schon das Drücken das Menü, dort beginnt auch das Verschieben der Szene
  const asked = useRef(false);
  const hint = useRef<HTMLDivElement>(null);
  /** Name, dessen Druck an die Szene weitergeht. */
  const passed = useRef<string>(undefined);
  const grabbed = useRef<{ at: THREE.Vector3; from: Place }>(undefined);
  const grab = (e: MouseEvent) => {
    const s = stage.current;
    if (!s || !building || e.button !== 0) return;
    const { name } = pressed.current;
    const found = name ? { id: name, point: undefined } : hitOf(e);
    if (!found || (!own.has(found.id) && found.id !== building.id)) return;
    // Am Namen gegriffen zählt der Boden darunter
    const at =
      found.point ??
      rayOf(e, s.camera).ray.intersectPlane(
        new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
        new THREE.Vector3(),
      );
    if (!at) return;
    s.controls.enabled = false;
    grabbed.current = { at, from: building.place ?? AT_PLAN };
  };
  const drag = (e: MouseEvent) => {
    const s = stage.current;
    if (!s || !grabbed.current || still(e)) return;
    const { at, from } = grabbed.current;
    // Auf der Höhe der gegriffenen Stelle bleibt sie genau unter dem Zeiger
    const to = rayOf(e, s.camera).ray.intersectPlane(
      new THREE.Plane(new THREE.Vector3(0, 1, 0), -at.y),
      new THREE.Vector3(),
    );
    if (to)
      preview({
        ...from,
        dx: Math.round((from.dx + to.x - at.x) / 10) * 10,
        dy: Math.round((from.dy + to.z - at.z) / 10) * 10,
      });
  };
  const release = () => {
    if (stage.current) stage.current.controls.enabled = true;
    if (grabbed.current && draft) place(draft.place);
    grabbed.current = undefined;
  };
  const pressed = useRef<{ x: number; y: number; name?: string }>({
    x: 0,
    y: 0,
  });
  /** Drehen und Verschieben sind kein Klick. */
  const still = (e: MouseEvent) =>
    Math.hypot(e.clientX - pressed.current.x, e.clientY - pressed.current.y) <
    5;

  /** Fliegt die Kamera um das Ziel; ohne Angabe bleibt der jeweilige Wert. */
  const flight = useRef(0);
  const fly = useCallback(
    (to: {
      around?: number;
      down?: number;
      distance?: number;
      target?: THREE.Vector3;
      /** Bildmitte neben der Mitte der Fläche, in Pixeln. */
      middle?: { x: number; y: number };
    }) => {
      const s = stage.current;
      if (!s) return;
      const { camera, controls } = s;
      const from = new THREE.Spherical().setFromVector3(
        camera.position.clone().sub(controls.target),
      );
      const start = controls.target.clone();
      const target = to.target ?? start;
      const { offsetX = 0, offsetY = 0 } = camera.view ?? {};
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
        if (to.middle)
          frame(s, {
            x: THREE.MathUtils.lerp(-offsetX, to.middle.x, k),
            y: THREE.MathUtils.lerp(-offsetY, to.middle.y, k),
          });
        controls.update();
        s.draw();
        if (p < 1) flight.current = requestAnimationFrame(step);
      };
      step();
    },
    [reduceMotion],
  );

  /** Passt Kästen in die freie Fläche ein. */
  const show = useCallback(
    (
      boxes: THREE.Box3[],
      closest: number,
      view: { around?: number; down?: number } = {},
    ) => {
      const s = stage.current;
      if (!s) return;
      const free = freeArea(s.gl.domElement);
      if (boxes.length === 0 || free.w <= 0 || free.h <= 0) return;
      const { theta, phi } = new THREE.Spherical().setFromVector3(
        s.camera.position.clone().sub(s.controls.target),
      );
      const to = {
        around: theta,
        // Aus flachem Winkel verdecken die Räume einander
        down: Math.min(phi, VIEW.down),
        ...view,
      };
      const half = THREE.MathUtils.degToRad(s.camera.fov / 2);
      const { target, distance } = fitBoxes(
        boxes,
        to,
        Math.tan(half) / (s.gl.domElement.clientHeight / 2),
        free,
      );
      fly({
        ...to,
        target,
        distance: Math.max(closest, distance),
        middle: free,
      });
    },
    [fly],
  );
  /** Passt die Elemente ein, die `shown` nennt. */
  const fit = useCallback(
    (
      shown: (id: string) => boolean,
      closest: number,
      view?: { around?: number; down?: number },
    ) => {
      show(
        [
          ...(built.current?.children ?? []),
          ...(shell.current?.group.children ?? []),
        ]
          .filter((o) => shown(String(o.userData["id"])))
          .map((o) => new THREE.Box3().setFromObject(o))
          .filter((b) => !b.isEmpty()),
        closest,
        view,
      );
    },
    [show],
  );
  /** Wer selbst dreht oder zoomt, behält die Kamera bis zur „Übersicht“ oder zum Ende der Simulation (R-9). */
  const steered = useRef(false);
  /** Alles Kräftige einpassen. */
  const overview = useCallback(
    (view?: { around?: number; down?: number }) => {
      steered.current = false;
      fit((id) => chosen(id) === 1, 900, view);
    },
    [fit, chosen],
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
    // Ein Klick ohne Bewegung übernimmt die Kamera nicht
    let before = { at: s.camera.position.clone(), steered: false };
    const grab = () => {
      stopFlight();
      before = { at: s.camera.position.clone(), steered: steered.current };
      steered.current = true;
      s.held = true;
    };
    // Beim Ziehen genügt Pixeldichte 1, das spart auf hochauflösenden Geräten den Großteil der Zeit (#575).
    // Erst mit der Bewegung, denn der Wechsel leert die Fläche und ein Klick zeichnet nicht neu
    const soften = () => {
      if (s.held && s.gl.getPixelRatio() > 1) s.gl.setPixelRatio(1);
    };
    const letGo = () => {
      s.held = false;
      const full = Math.min(window.devicePixelRatio, 2);
      const soft = s.gl.getPixelRatio() !== full;
      if (soft) s.gl.setPixelRatio(full);
      if (soft || s.staleShadow) s.draw();
      if (before.at.equals(s.camera.position)) steered.current = before.steered;
    };
    s.controls.addEventListener("start", grab);
    s.controls.addEventListener("change", soften);
    s.controls.addEventListener("end", letGo);
    const size = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      s.gl.setSize(w, h, false);
      const { view } = s.camera;
      frame(s, view ? { x: -view.offsetX, y: -view.offsetY } : freeArea(el));
      // `setSize` leert die Fläche, im nächsten Bild wäre es zu spät (#544)
      s.paint();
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
      topology: plan,
      at,
      look: (type) => deviceOf(type, catalog),
      weight: seen,
      services: site.services,
      wallOf,
    });
    const cables = showEdges
      ? buildCables(
          // Kabel innerhalb eines geschlossenen Hauses sieht niemand
          routes.filter(({ edge }) => edge.ends.some((e) => seen(e.node) > 0)),
          weight,
        ).children
      : [];
    if (cables.length > 0) group.add(...cables);
    built.current = group;
    const flat = spaceOf(topology.zones, 0);
    const houses = site.houses.map((house) => {
      const way = street && wayOf(house, flat, street);
      return {
        house,
        way,
        facility: site.facilities.get(house.id) ?? "praxis",
        door: way?.door ?? 2,
      };
    });
    // Blasse Häuser und einzelne Stockwerke bleiben ohne Hülle (R-5)
    const walls = buildShell({
      houses: houses.filter(({ house }) =>
        house.floors.every((f) => chosen(f.id) === 1),
      ),
      closed,
      at,
      wallOf,
    });
    shell.current = walls;
    const { center, radius } = new THREE.Box3()
      .setFromObject(group)
      .union(new THREE.Box3().setFromObject(walls.group))
      .getBoundingSphere(new THREE.Sphere());
    const ground = buildGround({
      houses,
      street,
      at: flat,
      devices: site.devices,
      middle: { x: center.x, y: center.z },
      radius,
      bare: environment !== "ohne",
    });
    s.scene.add(group, walls.group, ground);
    // Beim Ziehen bleibt der alte Schatten stehen, sonst kostet jedes Bild einen
    // Schattendurchlauf. Nach dem Loslassen wird einmal nachgezogen (#539).
    s.before = () => {
      if (walls.sink(s.camera)) s.staleShadow = true;
      if (s.staleShadow && !s.held) {
        s.staleShadow = false;
        s.gl.shadowMap.needsUpdate = true;
      }
    };
    if (radius > 0) shade(s, new THREE.Sphere(center, radius));
    s.draw();
    // Stockwerke gleiten beim Öffnen und Schließen an ihren Platz
    const from = lastAt.current;
    lastAt.current = at;
    const moves = [...group.children, ...walls.group.children].flatMap((o) => {
      const { id, floor } = o.userData as { id: string; floor?: string };
      const c = centreOf(floor ?? id, topology, NODE_SIZE);
      const by = c && from ? from(c).up - at(c).up : 0;
      return by ? [{ o, y: o.position.y, by }] : [];
    });
    let glide = 0;
    if (moves.length > 0 && !reduceMotion) {
      const begun = performance.now();
      const step = () => {
        const p = Math.min((performance.now() - begun) / FLY_MS, 1);
        for (const { o, y, by } of moves) o.position.y = y + by * (1 - p) ** 3;
        for (const c of cables) c.visible = p === 1;
        s.gl.shadowMap.needsUpdate = true;
        s.draw();
        if (p < 1) glide = requestAnimationFrame(step);
      };
      step();
    }
    return () => {
      cancelAnimationFrame(glide);
      s.scene.remove(group, walls.group, ground);
      dispose(group, walls.group, ground);
    };
  }, [
    topology,
    plan,
    site,
    street,
    wallOf,
    closed,
    chosen,
    catalog,
    at,
    routes,
    seen,
    weight,
    showEdges,
    theme,
    reduceMotion,
    environment,
  ]);

  // Als Text, damit nur baut, was die Umgebung ändert, nicht jede Karte oder jedes Token
  const around = useMemo(() => {
    const flat = spaceOf(stored.zones, 0);
    const model: SceneryModel = {
      prints: [
        ...settled.houses.map((h) => printOf(h, flat, ACCESS_SIZE)),
        // Zonen im Freien sind Flächen auf dem Boden
        ...(showZones ? stored.zones : []).flatMap(({ kind, area }) =>
          kind
            ? []
            : [
                {
                  l: area.x,
                  r: area.x + area.w,
                  t: area.y,
                  b: area.y + area.h,
                },
              ],
        ),
      ],
      street,
      ways: street ? settled.houses.map((h) => wayOf(h, flat, street)) : [],
      devices: settled.devices.map(({ x, y }) => ({ x, y })),
      lines: cableRoutes(stored, catalog, flat).map(({ points }) =>
        points.map(({ x, z }) => ({ x, y: z })),
      ),
    };
    return JSON.stringify(model);
  }, [stored, settled, street, catalog, showZones]);
  /** Rettungswagen und Figuren des Szenarios haben Vorrang (R-23). */
  const priority = useRef<Priority>({});
  const grown = useRef(false);
  useEffect(() => {
    const s = stage.current;
    if (!s || environment === "ohne") {
      grown.current = false;
      return;
    }
    const { group, move } = buildScenery(
      JSON.parse(around) as SceneryModel,
      environment,
    );
    s.scene.add(group);
    // Wächst aus dem Boden
    const begun = performance.now();
    let growing = 0;
    const grow = () => {
      // Ein Umbau lässt sie nicht neu wachsen
      const p =
        reduceMotion || grown.current
          ? 1
          : Math.min((performance.now() - begun) / GROW_MS, 1);
      if (p === 1) grown.current = true;
      group.scale.y = Math.max(1 - (1 - p) ** 3, 0.001);
      s.gl.shadowMap.needsUpdate = true;
      s.draw();
      if (p < 1) growing = requestAnimationFrame(grow);
    };
    grow();
    let alive = 0;
    let last = performance.now();
    let tick = last;
    let drew = false;
    let cost = 0;
    const live = () => {
      const now = performance.now();
      // Der Abstand zum nächsten Bild zeigt, was das letzte gekostet hat,
      // gedeckelt, sonst zählte ein verdeckter Tab
      if (drew) cost += (Math.min(now - tick, 250) - cost) * 0.15;
      tick = now;
      drew = false;
      if (cost > TOO_SLOW_MS) return;
      alive = requestAnimationFrame(live);
      // Langsame Geräte behalten so drei Viertel der Zeit für alles andere
      if (now - last < Math.max(LIFE_MS, cost > SLOW_MS ? cost * 4 : 0)) return;
      drew = true;
      // In kleinen Schritten, sonst liefen Autos ineinander
      for (let left = Math.min((now - last) / 1000, 0.5); left > 0; left -= 0.1)
        move(Math.min(left, 0.1), priority.current);
      last = now;
      // Dreht sich die Kamera, zeigt schon deren Bild den neuen Stand. Die Namen bleiben sonst stehen
      if (now - s.painted > LIFE_MS) s.gl.render(s.scene, s.camera);
    };
    if (!reduceMotion && !withoutGraphicsCard(s.gl)) live();
    return () => {
      cancelAnimationFrame(alive);
      cancelAnimationFrame(growing);
      s.scene.remove(group);
      dispose(group);
      s.gl.shadowMap.needsUpdate = true;
      s.draw();
    };
  }, [environment, around, reduceMotion, theme]);

  const card = useUi((u) => u.guide?.view);
  useEffect(() => {
    const s = stage.current;
    if (!s) return;
    frame(s, freeArea(s.gl.domElement));
    s.draw();
  }, [card]);

  // Die Geräte zur Wahl liegen sonst teils unter dem Menü „Aktionen“ (R-20)
  useEffect(() => {
    if (aim?.waiting && !steered.current)
      fit((id) => aim.nodes.includes(id), 1600);
  }, [aim, fit]);

  // Gewähltes hervorheben: Umriss, Kabel dicker
  useEffect(() => {
    const s = stage.current;
    if (!s || !built.current) return;
    const undo = mark(built.current, (id) => {
      if (id === lit?.edges[hop]) return 6;
      return isPicked(selection, id) ||
        own.has(id) ||
        inStep(id) ||
        id === over ||
        aim?.nodes.includes(id) ||
        lit?.edges.includes(id)
        ? 3
        : 0;
    });
    const dim = shell.current && over && glow(shell.current.group, over);
    s.draw();
    return () => {
      undo();
      if (dim) dim();
    };
  }, [
    selection,
    lit,
    hop,
    inStep,
    own,
    topology,
    catalog,
    at,
    weight,
    showZones,
    showEdges,
    theme,
    over,
    aim,
    closed,
    wallOf,
  ]);

  // Namen folgen jedem Bild (R-7)
  useEffect(() => {
    const s = stage.current;
    const el = canvas.current;
    if (!s || !el) return;
    s.drawn = () => {
      placeLabels(
        labels,
        names.current,
        s.camera,
        el.clientWidth,
        el.clientHeight,
      );
      placePacket();
    };
    s.draw();
  }, [labels, selection, lit, over, aim, ready, placePacket]);

  // Beim Öffnen und beim Wechsel von Gebäude oder Stockwerk einpassen, die Blickrichtung bleibt
  useEffect(() => {
    overview();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nicht bei jeder Änderung der Topologie
  }, [floor]);

  // Die Kamera zeigt Absender und Empfänger der Teilstrecke, am Ende wieder alles (R-9)
  const followed = useRef(false);
  const ended = useSim(({ sim }) => sim.status === "done");
  useEffect(() => {
    const cable = ended ? undefined : lit?.edges[hop];
    if (reduceMotion || (!cable && !followed.current)) return;
    if (cable) {
      followed.current = true;
      if (steered.current) return;
      const ends = [lit?.nodes[hop], lit?.nodes[hop + 1], cable];
      fit((id) => ends.includes(id), 1600);
    } else if (ended || !lit) {
      followed.current = false;
      if (!steered.current) overview();
      steered.current = false;
    }
    // Nach dem Einpassen des Stockwerks, sonst gewänne dessen Flug
  }, [lit, hop, floor, ended, reduceMotion, fit, overview]);

  // Figuren gehen den Weg des Kapitels, während der Aktion stehen sie am Ziel (R-19)
  const chapterAt = run?.at;
  const walks = useMemo(() => {
    if (!story || chapterAt === undefined) return [];
    const flat = spaceOf(topology.zones, 0);
    const paths = pathsOf({
      topology,
      houses: site.houses,
      at,
      street,
      wayOf: (house) => street && wayOf(house, flat, street),
      pads: floor ? [] : pads,
    });
    const needsCard = (id: string) =>
      JSON.stringify(
        catalog.actions.find((a) => a.id === id)?.requires ?? "",
      ).includes('"egk"');
    return walksOf(story, chapterAt, paths, needsCard);
  }, [story, chapterAt, topology, site, at, street, catalog, pads, floor]);
  const going = run?.since !== undefined;
  useEffect(() => {
    const s = stage.current;
    if (!s || !story) return;
    const group = new THREE.Group();
    const actors = walks.map((way) => ({ way, figure: figureOf(way.who) }));
    group.add(...actors.map((a) => a.figure.group));
    const places = [...new Set(story.flatMap((c) => c.node ?? []))];
    places.forEach((node, i) => {
      const pc = centreOf(node, topology, NODE_SIZE);
      if (!pc) return;
      const { x, y, up } = at({ x: pc.x + 6, y: pc.y + 72 });
      const room = topology.zones.find(
        (z) => z.kind === "raum" && holds(z.area, pc),
      );
      const staff = staffOf(OFFICE.test(room?.label ?? ""), i).group;
      staff.position.set(x, up, y);
      staff.rotation.y = 1.2;
      group.add(staff);
    });
    s.scene.add(group);
    // Die Kamera zeigt immer die Strecke, auf der gerade jemand geht
    const main = walks.find(
      (w) => w.to > w.from && w.who !== "wagen" && w.who !== "heli",
    );
    let shown: number | undefined;
    const follow = (leg: number) => {
      if (leg === shown || reduceMotion || steered.current) return;
      shown = leg;
      followed.current = true;
      const points = (main?.legs[leg] ?? []).map(
        (p) => new THREE.Vector3(p.x, p.up, p.y),
      );
      show([new THREE.Box3().setFromPoints(points).expandByScalar(90)], 1300);
    };
    let moving = 0;
    const move = () => {
      const { run } = useScenario.getState();
      const share = run && !reduceMotion ? wayShare(run) : 1;
      // Vor der Trage kommt der Wagen, die Kamera wartet schon an der Straße
      if (main && onWay) follow(poseOf(main, share)?.leg ?? 0);
      priority.current = { busy: true };
      for (const { way, figure } of actors) {
        const pose = poseOf(way, share);
        if (pose && way.who === "wagen") priority.current.siren = pose;
        figure.group.visible = !!pose;
        if (!pose) continue;
        figure.group.position.set(pose.x, pose.up, pose.y);
        figure.group.rotation.set(0, pose.turn, pose.pitch ?? 0, "YXZ");
        figure.group.scale.setScalar(Math.max(pose.size, 0.001));
        figure.walk(pose.moving ? performance.now() : undefined, pose);
      }
      s.draw();
      if (share < 1 && run?.since !== undefined)
        moving = requestAnimationFrame(move);
    };
    move();
    return () => {
      cancelAnimationFrame(moving);
      priority.current = {};
      s.scene.remove(group);
      dispose(group);
      s.draw();
    };
  }, [story, walks, topology, at, onWay, going, reduceMotion, show]);

  const turnBy = (angleBy: number) => {
    steered.current = true;
    fly({ around: angle() + angleBy });
  };
  const toast = useToast();
  const savePicture = async () => {
    const s = stage.current;
    if (!s) return;
    const { gl, scene, camera } = s;
    const shown = [...names.current.values()];
    if (packet.current) shown.push(packet.current.el);
    try {
      const picture = await pictureOf(gl.domElement, shown, (scale) => {
        const before = gl.getPixelRatio();
        gl.setPixelRatio(scale);
        gl.render(scene, camera);
        // Erst das nächste Bild stellt die Auflösung zurück, sonst wäre dieses leer
        requestAnimationFrame(() => {
          gl.setPixelRatio(before);
          gl.render(scene, camera);
        });
      });
      const name = suggestFileName(stored, "-3d.png");
      download(picture, name);
      toast.show(`Bild gespeichert: ${name}`, "done");
    } catch {
      toast.show("Das Bild ließ sich nicht speichern.", "error");
    }
  };
  const nearer = (factor: number) => {
    const s = stage.current;
    if (!s) return;
    steered.current = true;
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
          <>
            <canvas
              ref={canvas}
              role="img"
              aria-label={`3D-Ansicht: ${topology.name || "Topologie"}`}
              onPointerDown={(e) => {
                const name = passed.current;
                passed.current = undefined;
                pressed.current = {
                  x: e.clientX,
                  y: e.clientY,
                  ...(name && { name }),
                };
                grab(e);
              }}
              onPointerMove={(e) => {
                drag(e);
                if (e.buttons !== 0) return;
                const found = hitOf(e);
                const id = found?.id;
                const { classList } = e.currentTarget;
                const wall = found?.wall && !floor;
                const thing =
                  topology.nodes.some((n) => n.id === id) ||
                  topology.edges.some((c) => c.id === id);
                classList.toggle("is-hit", thing || !!wall);
                setOver(
                  thing || (wall && closed.has(id ?? "")) ? id : undefined,
                );
                if (hint.current) {
                  const { left, top } = e.currentTarget.getBoundingClientRect();
                  hint.current.style.transform = `translate(${String(e.clientX - left + 14)}px, ${String(e.clientY - top + 18)}px)`;
                }
                classList.toggle(
                  "is-movable",
                  !!building && !!id && own.has(id),
                );
              }}
              onPointerLeave={() => {
                setOver(undefined);
              }}
              onPointerUp={(e) => {
                release();
                const id = asked.current && still(e) && hitOf(e)?.id;
                asked.current = false;
                if (id) menuFor(id, e.clientX, e.clientY);
              }}
              onPointerCancel={release}
              onClick={(e) => {
                if (!still(e)) return;
                const { name } = pressed.current;
                const found = name ? undefined : hitOf(e);
                if (found?.wall && !floor) toggle(found.id);
                else pick(name ?? found?.id);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                if (e.buttons & 2) {
                  asked.current = true;
                  return;
                }
                const id = still(e) && hitOf(e)?.id;
                if (id) menuFor(id, e.clientX, e.clientY);
              }}
            />
            <div
              ref={hint}
              className="tiv-space__hint"
              aria-hidden="true"
              hidden={!over || !closed.has(over)}
            >
              Haus öffnen
            </div>
            <div
              role="group"
              aria-label="Elemente der 3D-Ansicht"
              // Über einem Namen lässt sich die Szene genauso zoomen
              onWheel={(e) => {
                canvas.current?.dispatchEvent(
                  new WheelEvent("wheel", e.nativeEvent),
                );
              }}
            >
              {labels.map(({ id, kind, name, title, Icon, fault }) => {
                const selected = isPicked(selection, id);
                const now = inStep(id);
                const text = now ? `${title}, aktueller Schritt` : title;
                const can = ready.has(id);
                const quiet =
                  kind === "node" && !can && !fault && !now && id !== goal;
                const aimed = aim?.nodes.includes(id);
                return (
                  <button
                    key={id}
                    ref={(el) => {
                      if (el) names.current.set(id, el);
                      else names.current.delete(id);
                    }}
                    type="button"
                    tabIndex={viewOnly ? -1 : undefined}
                    className={`tiv-space__name is-${kind}${selected ? " is-selected" : ""}${fault || (clash && selected) ? " is-fault" : ""}${now ? " is-sim" : ""}${quiet ? " is-quiet" : ""}${can && !fault ? " is-pin" : ""}${aimed ? " is-aimed" : ""}${aim && !aimed && can ? " is-faint" : ""}${over === id ? " is-over" : ""}`}
                    aria-label={text}
                    aria-pressed={selected}
                    title={text}
                    onPointerEnter={() => {
                      if (kind === "node") setOver(id);
                    }}
                    onPointerLeave={() => {
                      setOver(undefined);
                    }}
                    onFocus={() => stage.current?.draw()}
                    onBlur={() => stage.current?.draw()}
                    onClick={() => {
                      pick(id);
                    }}
                    // Ziehen am Namen dreht die Szene oder verschiebt das Gebäude
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      passed.current = id;
                      canvas.current?.dispatchEvent(
                        new PointerEvent("pointerdown", e.nativeEvent),
                      );
                    }}
                    onKeyDown={id === building?.id ? nudge : undefined}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      menuFor(id, e.clientX, e.clientY);
                    }}
                  >
                    {can && (
                      <Play
                        size={12}
                        aria-hidden="true"
                        className="tiv-space__play"
                      />
                    )}
                    {Icon && <Icon size={14} aria-hidden="true" />}
                    <span>{name}</span>
                    {fault && <AlertTriangle size={14} aria-hidden="true" />}
                    {clash && selected && <span>steht im Weg</span>}
                    {now && reduceMotion && <span>Aktueller Schritt</span>}
                  </button>
                );
              })}
            </div>
            {lit && !reduceMotion && (
              <SpacePacket
                routes={routes}
                hop={hop}
                onHop={onHop}
                onMove={movePacket}
              />
            )}
          </>
        )}
      </div>
      {viewOnly ? (
        <ViewFitButton
          onClick={() => {
            overview(VIEW);
          }}
        />
      ) : (
        <Panel position="bottom-left" className="tiv-zoom tiv-space__bars">
          {building && !failed && (
            <BuildingBar
              building={building}
              clash={clash}
              closed={closed.has(building.id)}
              onToggle={() => {
                toggle(building.id);
              }}
              onPreview={preview}
              onPlace={place}
            />
          )}
          <div role="group" aria-label="3D-Ansicht" className="tiv-zoom__bar">
            <BarUndo />
            <Button
              className="tiv-zoom__fit"
              title="Drehen und zoomen"
              aria-expanded={tools}
              disabled={failed}
              onClick={() => {
                setTools(!tools);
              }}
            >
              <Move3d size={16} aria-hidden="true" />
              Drehen
            </Button>
            {tools && (
              <>
                <Round
                  name="Nach links drehen"
                  Icon={RotateCcw}
                  disabled={failed}
                  onClick={() => {
                    turnBy(-Math.PI / 4);
                  }}
                />
                <Round
                  name="Nach rechts drehen"
                  Icon={RotateCw}
                  disabled={failed}
                  onClick={() => {
                    turnBy(Math.PI / 4);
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
              </>
            )}
            <Button
              className="tiv-zoom__fit"
              disabled={failed}
              onClick={() => {
                overview(VIEW);
              }}
            >
              <Maximize size={16} aria-hidden="true" />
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
            {!floor &&
              site.houses.some(
                (h) => !closed.has(h.id) && h.floors.length > 1,
              ) && (
                <label className="tiv-floors__gap">
                  Abstand
                  <input
                    type="range"
                    min={150}
                    max={Math.max(800, usual)}
                    step={10}
                    value={gap}
                    onChange={(e) => {
                      useUi
                        .getState()
                        .setView({ floorGap: Number(e.target.value) });
                    }}
                  />
                </label>
              )}
            <Button
              className="tiv-zoom__fit"
              title="Als Bild speichern"
              disabled={failed}
              onClick={() => void savePicture()}
            >
              <ImageDown size={16} aria-hidden="true" />
              Bild
            </Button>
            <Button
              variant="primary"
              className="tiv-zoom__fit tiv-space__scenario"
              onClick={() => {
                useScenario.getState().setOpen(true);
              }}
            >
              <Clapperboard size={16} aria-hidden="true" />
              Szenario
            </Button>
            <Button
              variant="primary"
              className="tiv-zoom__fit"
              onClick={() => {
                useUi.getState().setView({ space: false });
              }}
            >
              Zum Plan
            </Button>
          </div>
        </Panel>
      )}
    </>
  );
}

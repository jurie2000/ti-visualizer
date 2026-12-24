import { Panel, useReactFlow, ViewportPortal } from "@xyflow/react";
import { useEffect, useRef } from "react";
import {
  autoGap,
  buildingOf,
  containedNodes,
  floorsOf,
  placeOf,
} from "../engine/zones";
import { spaceGap } from "../engine/space";
import type { Point, Zone } from "../schema";
import {
  shownTopology,
  useCatalog,
  useOpen,
  useSettings,
  useShownTopology,
  useTopology,
  useUi,
} from "../store";
import { useToast } from "../ui/Toast";
import { ACCESS_SIZE, NODE_SIZE } from "./deviceStyle";
import { useFit } from "./iso";
import { KIND_NAME, type ConnectionFlowEdge } from "./toFlow";

/** Zeigt ein Stockwerk oder Gebäude, `undefined` zeigt alle (B-7). */
export const showFloor = (floor: string | undefined) => {
  // Eine Auswahl auf dem alten Stockwerk würde die Ansicht sofort zurückholen
  useUi.getState().select(undefined);
  useUi.getState().setView({ floor });
};

/** Knopf der Leiste, ohne `id` zeigt er alles. */
function FloorButton({
  id,
  shown,
  name,
}: {
  id?: string | undefined;
  shown: string | undefined;
  name: string;
}) {
  return (
    <button
      type="button"
      className="tiv-drawbar__btn"
      aria-pressed={shown === id}
      onClick={() => {
        showFloor(id);
      }}
    >
      {name}
    </button>
  );
}

/** Stockwerkleiste (B-7), bei mehreren Gebäuden mit einer Zeile zur Wahl des Gebäudes (B-18). */
export function FloorBar() {
  const topology = useShownTopology();
  const selection = useUi((s) => s.selection);
  const floor = useUi((s) => s.view.floor);
  const iso = useUi((s) => s.view.iso);
  const space = useUi((s) => s.view.space);
  const spatial = iso || space;
  const auto = (space ? spaceGap : autoGap)(topology.zones);
  const floorGap = useUi((s) => s.view.floorGap) ?? auto;
  const fit = useFit();
  const floors = floorsOf(topology.zones);
  const shown = topology.zones.find(
    (z) => z.id === floor && (z.kind === "stockwerk" || z.kind === "gebaeude"),
  );
  const exists = shown !== undefined;
  // Erst das Gebäude, dann seine Stockwerke (B-18); Stockwerke ohne Gebäude stehen bei „Alle“
  const buildings = topology.zones.filter((z) => z.kind === "gebaeude");
  const multi =
    buildings.length > 1 ||
    (buildings.length === 1 &&
      floors.some((f) => !buildingOf(f.area, topology.zones)));
  const building =
    shown?.kind === "gebaeude"
      ? shown
      : shown && multi
        ? buildingOf(shown.area, topology.zones)
        : undefined;
  const listed = !multi
    ? floors
    : building
      ? floors.filter((f) => buildingOf(f.area, topology.zones) === building)
      : floors.filter((f) => !buildingOf(f.area, topology.zones));

  // Geöffnete Datei mit Gebäude, das der Modus Einfach nicht zeigt (B-16)
  const opened = useOpen((s) => s.opened);
  const toast = useToast();
  useEffect(() => {
    if (useTopology.getState().topology !== shownTopology())
      toast.show(
        "Diese Datei enthält Räume, Stockwerke oder Gebäude. Der Modus Erweitert zeigt sie.",
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim Öffnen, nicht beim Wechsel des Modus
  }, [opened]);

  // Ein gewählter Raum verschwindet beim Wechsel nach Einfach, Entf dürfte ihn sonst ungesehen löschen
  const mode = useSettings((s) => s.mode);
  useEffect(() => {
    const { selection, select } = useUi.getState();
    if (
      mode === "simple" &&
      selection?.kind === "zone" &&
      !shownTopology().zones.some((z) => z.id === selection.id)
    )
      select(undefined);
  }, [mode]);

  // Ein gewähltes, neues oder verschobenes Gerät bleibt sichtbar, auch außerhalb des Grundrisses
  const count = useRef(topology.nodes.length);
  useEffect(() => {
    const added =
      topology.nodes.length > count.current
        ? topology.nodes.at(-1)?.id
        : undefined;
    count.current = topology.nodes.length;
    const { view, setView } = useUi.getState();
    if (!view.floor) return;
    const picked =
      selection?.kind === "node" || selection?.kind === "zone"
        ? selection.id
        : undefined;
    const id = added ?? picked;
    if (!id) return;
    const next = placeOf(
      id,
      topology.zones.find((z) => z.id === view.floor),
      topology,
      NODE_SIZE,
    )?.id;
    if (next !== view.floor) setView({ floor: next });
  }, [selection, topology]);

  // Entferntes oder umgewandeltes Stockwerk: zurück zu „Alle“
  useEffect(() => {
    if (floor && !exists) useUi.getState().setView({ floor: undefined });
  }, [floor, exists]);

  // Isometrisch bleibt die Kamera beim Wechsel stehen, nur der Abstand ändert den Platzbedarf.
  // Den Wechsel der Ansicht selbst passt IsoViewport ein (I-3).
  const stacked = floors.length > 0;
  const last = useRef({ iso, floor, floorGap, stacked });
  useEffect(() => {
    const old = last.current;
    last.current = { iso, floor, floorGap, stacked };
    if (old.iso !== iso) return;
    if (
      iso
        ? old.floorGap === floorGap && old.stacked === stacked
        : old.floor === floor
    )
      return;
    // erst nach dem Neuzeichnen, wie bei „Sortieren“
    const t = setTimeout(fit, 30);
    return () => {
      clearTimeout(t);
    };
  }, [floor, floorGap, stacked, iso, fit]);

  if (floors.length === 0 && !multi) return null;
  return (
    <Panel position="top-center" className="tiv-floorbar">
      {multi && (
        <div role="group" aria-label="Gebäude" className="tiv-floors">
          <FloorButton shown={building?.id} name="Alle" />
          {buildings.map((b) => (
            <FloorButton
              key={b.id}
              id={b.id}
              shown={building?.id}
              name={b.label ?? "Gebäude"}
            />
          ))}
        </div>
      )}
      {(!multi || listed.length > 0 || spatial) && (
        <div role="group" aria-label="Stockwerke" className="tiv-floors">
          {(!multi || listed.length > 0) && (
            <FloorButton id={building?.id} shown={floor} name="Alle" />
          )}
          {listed.map((f) => (
            <FloorButton
              key={f.id}
              id={f.id}
              shown={floor}
              name={f.label ?? "Stockwerk"}
            />
          ))}
          {spatial && (
            <label className="tiv-floors__gap">
              Abstand
              <input
                type="range"
                min={150}
                max={Math.max(800, auto)}
                step={10}
                value={floorGap}
                onChange={(e) => {
                  useUi
                    .getState()
                    .setView({ floorGap: Number(e.target.value) });
                }}
              />
            </label>
          )}
        </div>
      )}
    </Panel>
  );
}

/** Verweise am Steigschacht (B-8): wohin die Verbindungen des Grundrisses oder Gebäudes weiterlaufen. */
export function FloorLinks({
  floor,
  edges,
}: {
  floor: Zone;
  edges: ConnectionFlowEdge[];
}) {
  const topology = useTopology((s) => s.topology);
  const catalog = useCatalog((s) => s.catalog);
  const { getInternalNode } = useReactFlow();
  const here = new Set(
    containedNodes(floor, topology.nodes, NODE_SIZE).map((n) => n.id),
  );
  const nameOf = (id: string) => {
    const node = topology.nodes.find((n) => n.id === id);
    return (
      catalog.deviceTypes.find((d) => d.id === node?.type)?.abbr ??
      node?.label ??
      id
    );
  };
  const roomOf = (id: string) => {
    const room = topology.zones.find(
      (z) =>
        z.kind === "raum" &&
        containedNodes(z, topology.nodes, NODE_SIZE).some((n) => n.id === id),
    );
    return room?.label ? ` (${room.label})` : "";
  };
  const links = new Map<string, { target: Zone | undefined; from: string[] }>();
  const stubs: { id: string; kind: string; points: Point[] }[] = [];
  for (const e of edges) {
    const out = here.has(e.source);
    if (out === here.has(e.target)) continue;
    const [near, far] = out ? [e.source, e.target] : [e.target, e.source];
    const link = links.get(far) ?? {
      target: placeOf(far, floor, topology, NODE_SIZE),
      from: [],
    };
    link.from.push(nameOf(near));
    links.set(far, link);
    const node = getInternalNode(near);
    const via = e.data?.via ?? [];
    const path = out ? via : [...via].reverse();
    const [a] = path;
    if (!node || !a) continue;
    // Bis zum Steigschacht oder Hausanschluss, beim Gebäude auch durch seine Stockwerke (B-19)
    const box = floor.area;
    const inside = path.findIndex(
      (p) =>
        p.x < box.x ||
        p.x > box.x + box.w ||
        p.y < box.y ||
        p.y > box.y + box.h,
    );
    const end = Math.max(2, inside < 0 ? path.length : inside);
    const top = node.internals.positionAbsolute.y;
    // Der Flur liegt über oder unter dem Gerät (B-20)
    const y =
      a.y < top ? top : top + (node.measured.height ?? NODE_SIZE.height);
    stubs.push({
      id: e.id,
      kind: e.data?.kind ?? "phys",
      points: [{ x: a.x, y }, ...path.slice(0, end)],
    });
  }
  const own = buildingOf(floor.area, topology.zones);
  /** Ziel des Verweises: im eigenen Gebäude mit Pfeil nach oben oder unten, sonst mit Gebäudename (B-19). */
  const goal = (z: Zone | undefined) => {
    if (!z) return "▶ Außerhalb";
    const name = z.label ?? KIND_NAME[z.kind ?? "stockwerk"];
    if (z.kind === "gebaeude") return `▶ ${name}`;
    const other = buildingOf(z.area, topology.zones);
    if (other !== own)
      return `▶ ${other ? `${other.label ?? KIND_NAME.gebaeude}, ` : ""}${name}`;
    return `${level(z) > level(floor) ? "▲" : "▼"} ${name}`;
  };
  const level = (z: Zone | undefined) => z?.level ?? -Infinity;
  const list = [...links].sort(
    ([, a], [, b]) => level(b.target) - level(a.target),
  );
  const { x, y, w } = floor.area;
  const left = x + w + 20 + (floor.access ? ACCESS_SIZE : 0);
  return (
    <ViewportPortal>
      <svg className="tiv-floorstubs" aria-hidden="true">
        {stubs.map((s) => (
          <polyline
            key={s.id}
            points={s.points
              .map((p) => `${String(p.x)},${String(p.y)}`)
              .join(" ")}
            style={{
              stroke: `var(--tiv-edge-${s.kind})`,
              strokeWidth: `var(--tiv-edge-${s.kind}-width)`,
              strokeDasharray: `var(--tiv-edge-${s.kind}-dash)`,
            }}
          />
        ))}
      </svg>
      <ul
        className="tiv-floorlinks nodrag nopan"
        aria-label="Weiter auf anderen Stockwerken"
        style={{
          transform: `translate(${String(left)}px, ${String(y)}px)`,
        }}
      >
        {list.map(([id, { target, from }]) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => {
                showFloor(target?.id);
              }}
            >
              <strong>
                {goal(target)}: {nameOf(id)}
                {roomOf(id)}
              </strong>
              <span>ab {[...new Set(from)].join(", ")}</span>
            </button>
          </li>
        ))}
      </ul>
    </ViewportPortal>
  );
}

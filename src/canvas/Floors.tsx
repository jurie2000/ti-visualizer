import { Panel, useReactFlow, ViewportPortal } from "@xyflow/react";
import { useEffect, useRef } from "react";
import { autoGap, containedNodes, floorOf, floorsOf } from "../engine/zones";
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
import type { ConnectionFlowEdge } from "./toFlow";

/** Zeigt ein Stockwerk, `undefined` zeigt alle (B-7). */
export const showFloor = (floor: string | undefined) => {
  // Eine Auswahl auf dem alten Stockwerk würde die Ansicht sofort zurückholen
  useUi.getState().select(undefined);
  useUi.getState().setView({ floor });
};

/** Stockwerkleiste (B-7): erscheint nur bei Topologien mit Stockwerk. */
export function FloorBar() {
  const topology = useShownTopology();
  const selection = useUi((s) => s.selection);
  const floor = useUi((s) => s.view.floor);
  const iso = useUi((s) => s.view.iso);
  const auto = autoGap(topology.zones);
  const floorGap = useUi((s) => s.view.floorGap) ?? auto;
  const fit = useFit();
  const floors = floorsOf(topology.zones);
  const exists = floors.some((f) => f.id === floor);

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
    const next = floorOf(id, topology, NODE_SIZE)?.id;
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

  if (floors.length === 0) return null;
  return (
    <Panel position="top-center" className="tiv-floorbar">
      <div role="group" aria-label="Stockwerke" className="tiv-floors">
        {[undefined, ...floors].map((f) => (
          <button
            key={f?.id ?? "alle"}
            type="button"
            className="tiv-drawbar__btn"
            aria-pressed={floor === f?.id}
            onClick={() => {
              showFloor(f?.id);
            }}
          >
            {f ? (f.label ?? "Stockwerk") : "Alle"}
          </button>
        ))}
        {iso && (
          <label className="tiv-floors__gap">
            Abstand
            <input
              type="range"
              min={150}
              max={Math.max(800, auto)}
              step={10}
              value={floorGap}
              onChange={(e) => {
                useUi.getState().setView({ floorGap: Number(e.target.value) });
              }}
            />
          </label>
        )}
      </div>
    </Panel>
  );
}

/** Verweise am Steigschacht (B-8): wohin die Verbindungen des Grundrisses weiterlaufen. */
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
      target: floorOf(far, topology, NODE_SIZE),
      from: [],
    };
    link.from.push(nameOf(near));
    links.set(far, link);
    const node = getInternalNode(near);
    const via = e.data?.via ?? [];
    const [a, b] = out ? via : [...via].reverse();
    if (!node || !a || !b) continue;
    const y =
      node.internals.positionAbsolute.y +
      (node.measured.height ?? NODE_SIZE.height);
    stubs.push({
      id: e.id,
      kind: e.data?.kind ?? "phys",
      points: [{ x: a.x, y }, a, b],
    });
  }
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
                {target
                  ? `${level(target) > level(floor) ? "▲" : "▼"} ${target.label ?? "Stockwerk"}`
                  : "▶ Außerhalb"}
                : {nameOf(id)}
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

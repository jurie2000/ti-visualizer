import { NodeResizer, type NodeProps } from "@xyflow/react";
import { CircleCheck } from "lucide-react";
import { isoActive, useTopology, useUi } from "../store";
import { autoGap, DEFAULT_DOOR, nextFloor } from "../engine/zones";
import type { Access, Door, Zone, ZoneKind } from "../schema";
import { MIN_ZONE } from "./ZoneTools";
import { ACCESS_SIZE } from "./deviceStyle";
import { showFloor } from "./Floors";
import { ACCESS_NAME, KIND_NAME, type ZoneFlowNode } from "./toFlow";
import "./zone.css";
import { useEditLocked } from "./iso";

/** Höhe der Wände und Dicke der Bodenplatte, gemessen als Versatz in x und y (B-9). */
const WALL = 56;
const SLAB = 22;
/** Breite der Tür, ihr Abstand zur Ecke und die Höhe der Öffnung in der Wand (B-14). */
const DOOR = 44;
const DOOR_EDGE = 30;
const DOOR_TOP = 42;
const TURN = { bottom: 0, left: 90, top: 180, right: 270 } as const;

/** Beginn der Tür auf einer Wand der Länge `wall`. */
const doorAt = (wall: number, at: Door["at"]) =>
  at === "start"
    ? DOOR_EDGE
    : at === "end"
      ? wall - DOOR_EDGE - DOOR
      : (wall - DOOR) / 2;

/** Türsymbol im Grundriss: für die untere Wand gezeichnet und je Wand gedreht. Lage ab der Außenkante. */
function doorStyle({ side, at }: Door, { w, h }: { w: number; h: number }) {
  const flat = side === "top" || side === "bottom";
  const along = doorAt(flat ? w : h, at);
  const across = side === "top" || side === "left" ? 0 : (flat ? h : w) - DOOR;
  return {
    left: flat ? along : across,
    top: flat ? across : along,
    transform: `rotate(${String(TURN[side])}deg)`,
  };
}

/** Räumliche Kanten einer Fläche (B-9): Rückwände eines Raums, Bodenplatte eines Stockwerks. */
function Solid({
  w,
  h,
  kind,
  door,
}: {
  w: number;
  h: number;
  kind: ZoneKind;
  door: Door;
}) {
  const room = kind === "raum";
  const k = room ? -WALL : SLAB;
  // Ein Raum zeigt seine hinteren Wände, eine Platte ihre vorderen Stirnseiten
  const [x, y] = room ? [0, 0] : [w, h];
  const poly = (...pts: [number, number][]) => pts.join(" ");
  // Türöffnung in einer hinteren Wand (B-14)
  const along = door.side === "top";
  const from = doorAt(along ? w : h, door.at);
  const opening = [
    [from, 0],
    [from + DOOR, 0],
    [from + DOOR - DOOR_TOP, -DOOR_TOP],
    [from - DOOR_TOP, -DOOR_TOP],
  ].map(([a = 0, b = 0]): [number, number] => (along ? [a, b] : [b, a]));
  return (
    <svg className={`tiv-solid is-${kind}`} aria-hidden="true">
      <polygon points={poly([0, y], [w, y], [w + k, y + k], [k, y + k])} />
      <polygon points={poly([x, 0], [x, h], [x + k, h + k], [x + k, k])} />
      {room && (door.side === "top" || door.side === "left") && (
        <polygon className="tiv-solid__door" points={poly(...opening)} />
      )}
    </svg>
  );
}

/** Treppenhaus oder Fahrstuhl am Stockwerk (B-15): Grundriss, isometrisch ein Turm bis zum nächsten Stockwerk, Knöpfe nach oben und unten. */
function AccessTower({
  floor,
  access,
  iso,
}: {
  floor: Zone;
  access: Access;
  iso: boolean;
}) {
  const zones = useTopology((s) => s.topology.zones);
  const gap = useUi((s) => s.view.floorGap) ?? autoGap(zones);
  const up = nextFloor(zones, floor, 1);
  const s = ACCESS_SIZE;
  // Der Turm endet unter der Platte darüber, das oberste Stockwerk zeigt nur Wände
  const k = up ? SLAB - gap : -WALL;
  const poly = (...pts: [number, number][]) => pts.join(" ");
  // Zeichen auf der vorderen Wand: Treppenlauf im Zickzack oder Fahrstuhltür, `a` entlang der Wand, `t` nach oben
  const flight = 90;
  const turns = Math.max(1, Math.floor(-k / flight));
  const marks: [number, number][] =
    access === "treppenhaus"
      ? Array.from({ length: turns + 1 }, (_, i) => [
          i % 2 ? s - 14 : 14,
          Math.min(i * flight, -k),
        ])
      : [
          [34, 0],
          [34, 48],
          [60, 48],
          [60, 0],
          [60, 48],
          [86, 48],
          [86, 0],
        ];
  const sign = poly(...marks.map(([a, t]): [number, number] => [a - t, s - t]));
  return (
    <div className={`tiv-access is-${access}`}>
      <svg className="tiv-access__plan" aria-hidden="true">
        {iso && (
          <>
            <polygon
              className="tiv-access__slab"
              points={poly(
                [0, s],
                [s, s],
                [s + SLAB, s + SLAB],
                [SLAB, s + SLAB],
              )}
            />
            <polygon
              className="tiv-access__slab"
              points={poly(
                [s, 0],
                [s, s],
                [s + SLAB, s + SLAB],
                [s + SLAB, SLAB],
              )}
            />
          </>
        )}
        <rect width={s} height={s} />
        {access === "fahrstuhl" ? (
          <path d="M12 12H108V108H12ZM12 12L108 108M108 12L12 108" />
        ) : (
          <path d="M12 12H108V108H12ZM12 60H108M28 12V108M44 12V108M60 12V108M76 12V108M92 12V108" />
        )}
        {iso && (
          <>
            <polygon
              className="tiv-access__wall"
              points={poly([0, s], [s, s], [s + k, s + k], [k, s + k])}
            />
            <polygon
              className="tiv-access__wall"
              points={poly([s, 0], [s, s], [s + k, s + k], [s + k, k])}
            />
            <polyline className="tiv-access__sign" points={sign} />
          </>
        )}
      </svg>
      <span className="tiv-access__go nodrag nopan nokey">
        {([1, -1] as const).map((dir) => {
          const to = nextFloor(zones, floor, dir);
          return (
            to && (
              <button
                key={dir}
                type="button"
                aria-label={`${ACCESS_NAME[access]} ${dir > 0 ? "hoch" : "runter"}: ${to.label ?? "Stockwerk"}`}
                title={to.label ?? "Stockwerk"}
                onClick={(e) => {
                  e.stopPropagation();
                  showFloor(to.id);
                }}
              >
                {dir > 0 ? "▲" : "▼"}
              </button>
            )
          );
        })}
      </span>
    </div>
  );
}

/** Zone auf der Canvas (FR-15): Rahmen, Name; Auswahl zeigt Häkchen und dickeren Rahmen, nicht nur Farbe. Name als Text, nie als HTML (D10). */
export function ZoneNode({ data, selected }: NodeProps<ZoneFlowNode>) {
  const { zone } = data;
  const locked = useEditLocked();
  const iso = useUi(isoActive);
  const door = zone.door ?? DEFAULT_DOOR;
  // Beim Ziehen am Anfasser zählt die vorläufige Größe (T-716)
  const area = useUi((s) =>
    s.zoneResize?.id === zone.id ? s.zoneResize : zone.area,
  );
  const setZone = useTopology((s) => s.setZone);
  const live = (p: {
    x: number;
    y: number;
    width: number;
    height: number;
  }) => ({
    id: zone.id,
    x: Math.round(p.x),
    y: Math.round(p.y),
    w: Math.round(p.width),
    h: Math.round(p.height),
  });
  return (
    <div
      className={`tiv-zone tiv-zone--${zone.tone}${zone.shape === "ellipse" ? " is-ellipse" : ""}${zone.kind ? ` is-${zone.kind}` : ""}${selected ? " is-selected" : ""}`}
    >
      {/* Anfasser an Ecken und Kanten nur bei gewählter Zone, per Maus; Form bleibt (T-716) */}
      <NodeResizer
        isVisible={selected && !locked}
        minWidth={MIN_ZONE.w}
        minHeight={MIN_ZONE.h}
        handleClassName="tiv-zone__handle"
        lineClassName="tiv-zone__line"
        onResizeStart={() => {
          useUi
            .getState()
            .setZoneResize(
              live({ ...zone.area, width: zone.area.w, height: zone.area.h }),
            );
        }}
        onResize={(_, p) => {
          useUi.getState().setZoneResize(live(p));
        }}
        onResizeEnd={(_, p) => {
          const r = live(p);
          useUi.getState().setZoneResize(undefined);
          setZone(zone.id, { x: r.x, y: r.y, w: r.w, h: r.h });
        }}
      />
      <span className="tiv-zone__name">
        {zone.label ?? (zone.kind ? KIND_NAME[zone.kind] : "Zone")}
        {selected && (
          <CircleCheck size={14} aria-hidden="true" className="tiv-zone__sel" />
        )}
      </span>
      {iso && zone.kind && <Solid {...area} kind={zone.kind} door={door} />}
      {zone.kind === "raum" && (
        <span
          className="tiv-zone__door"
          style={doorStyle(door, area)}
          aria-hidden="true"
        />
      )}
      {zone.kind === "stockwerk" && (
        <span className="tiv-zone__shaft" aria-hidden="true">
          Steigschacht
        </span>
      )}
      {zone.access && (
        <AccessTower floor={zone} access={zone.access} iso={iso} />
      )}
    </div>
  );
}

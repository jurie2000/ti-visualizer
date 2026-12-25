import { NodeResizer, type NodeProps } from "@xyflow/react";
import { CircleCheck } from "lucide-react";
import { useTopology, useUi } from "../store";
import { DEFAULT_DOOR, DOOR, doorAt, nextFloor } from "../engine/zones";
import type { Access, Door, Zone } from "../schema";
import { MIN_ZONE } from "./ZoneTools";
import { ACCESS_SIZE } from "./deviceStyle";
import { showFloor } from "./Floors";
import { ACCESS_NAME, zoneName, type ZoneFlowNode } from "./toFlow";
import "./zone.css";
import { useEditLocked } from "./fit";

const TURN = { bottom: 0, left: 90, top: 180, right: 270 } as const;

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

/** Treppenhaus oder Fahrstuhl am Stockwerk (B-15): Grundriss mit Knöpfen nach oben und unten. */
function AccessTower({ floor, access }: { floor: Zone; access: Access }) {
  const zones = useTopology((s) => s.topology.zones);
  const s = ACCESS_SIZE;
  return (
    <div className={`tiv-access is-${access}`}>
      <svg className="tiv-access__plan" aria-hidden="true">
        <rect width={s} height={s} />
        {access === "fahrstuhl" ? (
          <path d="M12 12H108V108H12ZM12 12L108 108M108 12L12 108" />
        ) : (
          <path d="M12 12H108V108H12ZM12 60H108M28 12V108M44 12V108M60 12V108M76 12V108M92 12V108" />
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
      {/* Tastaturweg: Zone wählen, dann „Zone bearbeiten“ im Detailpanel */}
      <span
        className="tiv-zone__name"
        onDoubleClick={() => {
          if (!locked) useUi.getState().nameZone(zone.id);
        }}
      >
        {zoneName(zone)}
        {selected && (
          <CircleCheck size={14} aria-hidden="true" className="tiv-zone__sel" />
        )}
      </span>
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
      {zone.access && <AccessTower floor={zone} access={zone.access} />}
    </div>
  );
}

import { NodeResizer, type NodeProps } from "@xyflow/react";
import { CircleCheck } from "lucide-react";
import { isoActive, useTopology, useUi } from "../store";
import type { ZoneKind } from "../schema";
import { MIN_ZONE } from "./ZoneTools";
import { KIND_NAME, type ZoneFlowNode } from "./toFlow";
import "./zone.css";
import { useEditLocked } from "./iso";

/** Höhe der Wände und Dicke der Bodenplatte, gemessen als Versatz in x und y (B-9). */
const WALL = 56;
const SLAB = 22;

/** Räumliche Kanten einer Fläche (B-9): Rückwände eines Raums, Bodenplatte eines Stockwerks. */
function Solid({ w, h, kind }: { w: number; h: number; kind: ZoneKind }) {
  const room = kind === "raum";
  const k = room ? -WALL : SLAB;
  // Ein Raum zeigt seine hinteren Wände, eine Platte ihre vorderen Stirnseiten
  const [x, y] = room ? [0, 0] : [w, h];
  const poly = (...pts: [number, number][]) => pts.join(" ");
  return (
    <svg className={`tiv-solid is-${kind}`} aria-hidden="true">
      <polygon points={poly([0, y], [w, y], [w + k, y + k], [k, y + k])} />
      <polygon points={poly([x, 0], [x, h], [x + k, h + k], [x + k, k])} />
    </svg>
  );
}

/** Zone auf der Canvas (FR-15): Rahmen, Name; Auswahl zeigt Häkchen und dickeren Rahmen, nicht nur Farbe. Name als Text, nie als HTML (D10). */
export function ZoneNode({ data, selected }: NodeProps<ZoneFlowNode>) {
  const { zone } = data;
  const locked = useEditLocked();
  const iso = useUi(isoActive);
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
      {iso && zone.kind && <Solid {...zone.area} kind={zone.kind} />}
      {zone.kind === "raum" && (
        <span className="tiv-zone__door" aria-hidden="true" />
      )}
      {zone.kind === "stockwerk" && (
        <span className="tiv-zone__shaft" aria-hidden="true">
          Steigschacht
        </span>
      )}
    </div>
  );
}

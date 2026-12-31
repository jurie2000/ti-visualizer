import {
  NodeResizer,
  NodeToolbar,
  Position,
  useViewport,
  type NodeProps,
} from "@xyflow/react";
import { CircleCheck, Lock as LockIcon, LockOpen } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTopology, useUi, useEditLocked } from "../../store";
import {
  DEFAULT_DOOR,
  DOOR,
  doorAt,
  nextFloor,
  ACCESS_NAME,
  zoneName,
} from "../../engine/plan/zones";
import { LIMITS, type Access, type Door, type Zone } from "../../schema";
import { MIN_ZONE } from "./ZoneTools";
import { zoneColor } from "../../ui/deviceStyle";
import { ACCESS_SIZE } from "../../engine/plan/sizes";
import { showFloor } from "./Floors";
import type { ZoneFlowNode } from "../toFlow";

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

/** Name im Plan bearbeiten (#554): Enter und Verlassen übernehmen, Esc verwirft. */
function NameInput({ zone, fresh }: { zone: Zone; fresh: boolean }) {
  const stored = zone.label ?? "";
  const [draft, setDraft] = useState(stored);
  const input = useRef<HTMLInputElement>(null);
  const discard = useRef(false);
  const { zoom } = useViewport();
  useEffect(() => {
    // Ohne preventScroll verschiebt der Browser die Fläche
    input.current?.focus({ preventScroll: true });
    input.current?.select();
  }, []);
  /** Zurück auf die Zone: der Fokuswechsel beendet das Bearbeiten. */
  const leave = (el: HTMLElement) => {
    el.closest<HTMLElement>(".react-flow__node")?.focus({
      preventScroll: true,
    });
    el.blur();
  };
  return (
    <input
      ref={input}
      type="text"
      className="tiv-zone__name nodrag nopan nokey"
      aria-label="Name der Zone"
      placeholder="Name"
      maxLength={LIMITS.name}
      size={Math.max(8, draft.length + 1)}
      style={{ "--zoom": zoom } as CSSProperties}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
      }}
      onBlur={() => {
        if (!discard.current && draft !== stored)
          useTopology.getState().setZone(zone.id, { label: draft });
        useUi.getState().stopNaming();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          discard.current = e.key === "Escape";
          leave(e.currentTarget);
        }
        // Entf löscht eine eben aufgezogene Zone, solange nichts getippt wurde (#437)
        if (e.key === "Delete" && fresh && draft === stored) {
          e.preventDefault();
          discard.current = true;
          useTopology.getState().removeZone(zone.id);
          useUi.getState().select(undefined);
        }
      }}
    />
  );
}

/** Schloss an der Zone (B-3): geschlossen zieht der Inhalt mit, offen bewegt sich nur die Zone. */
function Lock({ zone, visible }: { zone: Zone; visible: boolean }) {
  const closed = zone.withContents ?? false;
  const Icon = closed ? LockIcon : LockOpen;
  return (
    <NodeToolbar
      isVisible={visible}
      position={Position.Top}
      align="end"
      offset={0}
      className="tiv-lockbar"
      // Die Ebene der Zone läge unter dem Plan
      style={{ zIndex: 5 }}
    >
      <button
        type="button"
        role="switch"
        className="tiv-lock"
        aria-label="Inhalt mitverschieben"
        aria-checked={closed}
        onClick={() => {
          useTopology.getState().setZone(zone.id, { withContents: !closed });
        }}
      >
        <Icon size={18} strokeWidth={2.4} aria-hidden="true" />
        <span aria-hidden="true">
          {closed
            ? "Inhalt wird mitverschoben"
            : "Nur die Zone wird verschoben"}
        </span>
      </button>
    </NodeToolbar>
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
  const naming = useUi((s) =>
    s.naming?.id === zone.id ? s.naming : undefined,
  );
  const [hover, setHover] = useState(false);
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
      className={`tiv-zone${zone.shape === "ellipse" ? " is-ellipse" : ""}${zone.kind ? ` is-${zone.kind}` : ""}${selected ? " is-selected" : ""}`}
      style={{ "--zone": zoneColor(zone.tone) } as CSSProperties}
      onMouseEnter={() => {
        setHover(true);
      }}
      onMouseLeave={() => {
        setHover(false);
      }}
    >
      <Lock zone={zone} visible={(selected || hover) && !locked} />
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
      {naming && !locked ? (
        <NameInput zone={zone} fresh={naming.fresh} />
      ) : (
        <button
          type="button"
          className="tiv-zone__name nokey"
          tabIndex={selected && !locked ? 0 : -1}
          title={locked ? undefined : "Namen bearbeiten"}
          onClick={(e) => {
            const ui = useUi.getState();
            if (locked || ui.multi) return;
            // React Flow wählte die Zone danach noch einmal und beendete das Bearbeiten
            e.stopPropagation();
            ui.nameZone(zone.id);
          }}
        >
          {zoneName(zone)}
          {selected && (
            <CircleCheck
              size={14}
              aria-hidden="true"
              className="tiv-zone__sel"
            />
          )}
        </button>
      )}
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

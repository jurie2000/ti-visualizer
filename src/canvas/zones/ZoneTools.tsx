import { Panel, useReactFlow } from "@xyflow/react";
import { Circle, Square } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useSettings, useTopology, useUi, useEditLocked } from "../../store";
import type { ZoneTool } from "../../store/uiStore";
import { useToast } from "../../ui/Toast";
import { KIND_ICON } from "../../ui/deviceStyle";
import { KIND_NAME } from "../../engine/plan/zones";

/** Mindestgröße einer aufgezogenen Zone in Flusskoordinaten (Mockup `zdraw`: 40 × 30). */
export const MIN_ZONE = { w: 40, h: 30 };

const TOOLS: { shape: ZoneTool; label: string; Icon: typeof Square }[] = [
  { shape: "rect", label: "Rechteck", Icon: Square },
  { shape: "ellipse", label: "Ellipse", Icon: Circle },
  { shape: "raum", label: "Raum", Icon: KIND_ICON.raum },
  { shape: "stockwerk", label: "Stockwerk", Icon: KIND_ICON.stockwerk },
  { shape: "gebaeude", label: "Gebäude", Icon: KIND_ICON.gebaeude },
];

const hint = (tool: ZoneTool, label: string) =>
  `${label}${tool in KIND_NAME ? "" : " als Zone"} aufziehen`;

interface Drag {
  /** Ecken in Bildschirmkoordinaten (Vorschau) und Flusskoordinaten (Ergebnis). */
  a: { x: number; y: number; fx: number; fy: number };
  b: { x: number; y: number; fx: number; fy: number };
}

/**
 * Zonen-Werkzeug (T-715, FR-15, Mockup `drawTools`/`zdraw`): Form wählen, dann die Zone auf der
 * Fläche aufziehen. Esc oder derselbe Knopf bricht ab, danach ist die Zone gewählt. Das Aufziehen
 * ist Mausbedienung, einen Tastaturweg gibt es nicht (D10-Ausnahme, Entscheidung Justin 2026-11-12).
 */
export function ZoneTools() {
  const tool = useUi((s) => s.zoneTool);
  const locked = useEditLocked();
  const space = useUi((s) => s.view.space);
  const active = tool !== undefined && !locked;
  // Räume und Stockwerke nur in Erweitert (B-16)
  const mode = useSettings((s) => s.mode);
  const tools = TOOLS.filter(
    (t) => mode === "advanced" || !(t.shape in KIND_NAME),
  );
  const gone = tool && !tools.some((t) => t.shape === tool);
  const { screenToFlowPosition } = useReactFlow();
  const addZone = useTopology((s) => s.addZone);
  const toast = useToast();
  const [drag, setDrag] = useState<Drag>();
  const [open, setOpen] = useState(false);
  const bar = useRef<HTMLDivElement>(null);

  // Wie jedes Menü: Klick daneben oder Escape klappt zu (M-1)
  useEffect(() => {
    if (!open) return;
    const away = (e: globalThis.PointerEvent) => {
      if (!bar.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Startet die Simulation oder die 3D-Ansicht, ist die Fläche gesperrt (R-1): das Werkzeug fällt zurück
  useEffect(() => {
    if ((locked || gone) && tool) useUi.getState().setZoneTool(undefined);
  }, [locked, gone, tool]);

  useEffect(() => {
    if (!tool) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      useUi.getState().setZoneTool(undefined);
      setDrag(undefined);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [tool]);

  const point = (e: PointerEvent) => {
    const f = screenToFlowPosition({ x: e.clientX, y: e.clientY });
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, fx: f.x, fy: f.y };
  };
  const finish = () => {
    if (!drag || !tool) return;
    const w = Math.abs(drag.b.fx - drag.a.fx);
    const h = Math.abs(drag.b.fy - drag.a.fy);
    setDrag(undefined);
    if (w < MIN_ZONE.w || h < MIN_ZONE.h) return;
    const r = addZone(
      {
        x: Math.round(Math.min(drag.a.fx, drag.b.fx)),
        y: Math.round(Math.min(drag.a.fy, drag.b.fy)),
        w: Math.round(w),
        h: Math.round(h),
      },
      undefined,
      tool,
    );
    if (!r.ok) {
      toast.show(r.reason);
      return;
    }
    useUi.getState().setZoneTool(undefined);
    if (r.id) useUi.getState().nameZone(r.id, true);
  };

  // In 3D lässt sich nichts zeichnen (R-1)
  if (space) return null;
  return (
    <>
      <Panel position="top-right" className="tiv-drawbar tiv-drawbar--zone">
        <div
          ref={bar}
          role="group"
          aria-label="Zone zeichnen"
          className={`tiv-drawbar__bar${open || active ? " is-open" : ""}`}
        >
          <button
            type="button"
            className="tiv-drawbar__title"
            aria-expanded={open || active}
            onClick={() => {
              setOpen(!open);
            }}
          >
            Zone zeichnen
          </button>
          <div className="tiv-drawbar__tools">
            {tools.map(({ shape, label, Icon }) => (
              <button
                key={shape}
                type="button"
                className="tiv-drawbar__btn"
                aria-pressed={tool === shape}
                disabled={locked}
                title={hint(shape, label)}
                aria-label={hint(shape, label)}
                onClick={() => {
                  useUi
                    .getState()
                    .setZoneTool(tool === shape ? undefined : shape);
                }}
              >
                <Icon size={15} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          {active && (
            <span className="tiv-drawbar__hint">
              {`${TOOLS.find((t) => t.shape === tool)?.label ?? ""} auf der Fläche aufziehen · Esc bricht ab`}
            </span>
          )}
        </div>
      </Panel>
      {active && (
        <div
          className="tiv-zonedraw"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const p = point(e);
            setDrag({ a: p, b: p });
          }}
          onPointerMove={(e) => {
            if (drag) setDrag({ ...drag, b: point(e) });
          }}
          onPointerUp={finish}
          onPointerCancel={() => {
            setDrag(undefined);
          }}
        >
          {drag && (
            <div
              className={`tiv-zonedraw__box${tool === "ellipse" ? " is-ellipse" : ""}`}
              style={{
                left: Math.min(drag.a.x, drag.b.x),
                top: Math.min(drag.a.y, drag.b.y),
                width: Math.abs(drag.b.x - drag.a.x),
                height: Math.abs(drag.b.y - drag.a.y),
              }}
            />
          )}
        </div>
      )}
    </>
  );
}

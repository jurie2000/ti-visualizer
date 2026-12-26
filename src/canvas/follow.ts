import {
  getViewportForBounds,
  useReactFlow,
  useViewportStore,
  type Rect,
  type Viewport,
} from "@xyflow/react";
import { useEffect, useRef } from "react";
import type { BoundStep } from "../engine/simulation";
import { cardOpen, GUIDE_MIN_WIDTH, useUi } from "../store";
import { useFit } from "./fit";
import type { ConnectionFlowEdge, DeviceFlowNode } from "./toFlow";

/** Freie Ränder der Fläche: Leisten oben und unten, Übersichtskarte rechts, Karte links. */
export interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const margins = (width: number, minimap: boolean): Margins => {
  const wide = width > GUIDE_MIN_WIDTH;
  return {
    top: 64,
    bottom: 64,
    left: wide && cardOpen() ? 384 : 24,
    right: wide && minimap ? 224 : 24,
  };
};

/** Ausschnitt, der `area` frei von den Rändern zeigt; `undefined`, wenn `now` das schon tut. */
export function viewportFor(
  area: Rect,
  now: Viewport,
  { width, height }: { width: number; height: number },
  m: Margins,
): Viewport | undefined {
  const x = area.x * now.zoom + now.x;
  const y = area.y * now.zoom + now.y;
  if (
    x >= m.left &&
    y >= m.top &&
    x + area.width * now.zoom <= width - m.right &&
    y + area.height * now.zoom <= height - m.bottom
  )
    return undefined;
  const px = (n: number) => `${String(n)}px` as `${number}px`;
  return getViewportForBounds(area, width, height, 0.2, 1, {
    top: px(m.top),
    right: px(m.right),
    bottom: px(m.bottom),
    left: px(m.left),
  });
}

/**
 * Beim Abspielen zeigt der Plan alle Geräte des Schritts samt ihren Leitungen,
 * danach wieder die Übersicht. Wer selbst verschiebt oder zoomt, behält seine
 * Ansicht (wie R-9). Im Grundriss passt `useFit` Stockwerk und Außengeräte ein.
 */
export function useFollow(
  step: BoundStep | undefined,
  floor: string | undefined,
) {
  const { getNodesBounds, getEdge, getViewport, setViewport } = useReactFlow<
    DeviceFlowNode,
    ConnectionFlowEdge
  >();
  const width = useViewportStore((s) => s.width);
  const height = useViewportStore((s) => s.height);
  const { space, minimap } = useUi((s) => s.view);
  const fit = useFit();
  const moved = useRef(false);
  const live = step !== undefined;

  useEffect(() => {
    if (live) useUi.getState().setSteered(false);
    else if (moved.current) {
      moved.current = false;
      if (!useUi.getState().steered) fit();
    }
  }, [live, fit]);

  useEffect(() => {
    if (!step || space || !width || !height || useUi.getState().steered) return;
    if (floor) {
      moved.current = true;
      fit();
      return;
    }
    const ids = step.anchor ? [...step.nodes, step.anchor] : step.nodes;
    if (ids.length === 0) return;
    const box = getNodesBounds(ids);
    const points = step.edges.flatMap((id) => {
      const data = getEdge(id)?.data;
      return (data?.waypoints.length ? data.waypoints : data?.via) ?? [];
    });
    const xs = [box.x, box.x + box.width, ...points.map((p) => p.x)];
    const ys = [box.y, box.y + box.height, ...points.map((p) => p.y)];
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    const next = viewportFor(
      { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y },
      getViewport(),
      { width, height },
      margins(width, minimap),
    );
    if (!next) return;
    moved.current = true;
    void setViewport(next);
  }, [
    step,
    floor,
    space,
    minimap,
    width,
    height,
    fit,
    getNodesBounds,
    getEdge,
    getViewport,
    setViewport,
  ]);
}

import {
  getViewportForBounds,
  useReactFlow,
  useViewportStore,
  type Rect,
  type Viewport,
} from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { BoundStep } from "../engine/flow/bindFlow";
import type { Point } from "../schema";
import { useSettings, useShownTopology, useUi } from "../store";
import { isNarrow } from "../ui/narrow";
import { NODE_SIZE } from "../engine/plan/sizes";
import { margins, useFit } from "./fit";
import type { ConnectionFlowEdge, DeviceFlowNode } from "./toFlow";

/** Ausschnitt, der `area` frei von den Rändern zeigt; `undefined`, wenn `now` das schon tut. */
export function viewportFor(
  area: Rect,
  now: Viewport,
  { width, height }: { width: number; height: number },
  m: ReturnType<typeof margins>,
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
 * `chased`: `useChase` führt die Ansicht, hier bleibt nur die Übersicht am Ende.
 */
export function useFollow(
  step: BoundStep | undefined,
  floor: string | undefined,
  chased: boolean,
) {
  const { getNodesBounds, getEdge, getViewport, setViewport } = useReactFlow<
    DeviceFlowNode,
    ConnectionFlowEdge
  >();
  const width = useViewportStore((s) => s.width);
  const height = useViewportStore((s) => s.height);
  const space = useUi((s) => s.view.space);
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
    if (chased) {
      moved.current = true;
      return;
    }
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
      margins(),
    );
    if (!next) return;
    moved.current = true;
    void setViewport(next);
  }, [
    step,
    floor,
    chased,
    space,
    width,
    height,
    fit,
    getNodesBounds,
    getEdge,
    getViewport,
    setViewport,
  ]);
}

/** Zoom, bei dem Gerätenamen auf dem Handy lesbar sind. */
const READABLE = 0.85;
/** Passt der ganze Plan mindestens so groß ins Bild, folgt die Ansicht nicht einzeln. */
const WHOLE = 0.6;
/** Nach dieser Zeit hat die Ansicht rund zwei Drittel des Wegs aufgeholt. */
const LAG_MS = 180;
/** Weiter als so viele Pixel läuft das Paket der Bildmitte nie voraus. */
const LEAD = 90;

/**
 * Auf schmalen Bildschirmen wäre der ganze Schritt unlesbar klein: Die Ansicht
 * fährt dort mit dem Paket von Gerät zu Gerät (H-4). `undefined`, wenn der Plan
 * lesbar ins Bild passt, sonst die Funktion, die die Lage des Pakets entgegennimmt.
 */
export function useChase(step: BoundStep | undefined, on: boolean) {
  const { getNodesBounds, getViewport, setViewport } = useReactFlow();
  const width = useViewportStore((s) => s.width);
  const height = useViewportStore((s) => s.height);
  const space = useUi((s) => s.view.space);
  const reduceMotion = useSettings((s) => s.reduceMotion);
  const { nodes } = useShownTopology();
  const far = useMemo(() => {
    const xs = nodes.map((n) => n.position.x);
    const ys = nodes.map((n) => n.position.y);
    const w = Math.max(...xs) - Math.min(...xs) + NODE_SIZE.width;
    const h = Math.max(...ys) - Math.min(...ys) + NODE_SIZE.height;
    return Math.min(width / w, height / h) < WHOLE;
  }, [nodes, width, height]);
  const active = on && !space && far && isNarrow();
  const idle = step === undefined;

  const target = useRef<Point>(undefined);
  /** Das Paket ist eingeholt; zu einem neuen Startgerät fährt die Ansicht erst sanft hin. */
  const caught = useRef(false);
  const frame = useRef(0);
  const look = useCallback(
    (at: Point) => {
      const before = target.current;
      if (!before || Math.hypot(at.x - before.x, at.y - before.y) > 150)
        caught.current = false;
      target.current = at;
      if (frame.current) return;
      const jump =
        reduceMotion || matchMedia("(prefers-reduced-motion: reduce)").matches;
      const m = margins();
      const cx = (m.left + width - m.right) / 2;
      const cy = (m.top + height - m.bottom) / 2;
      let last = performance.now();
      const move = (time: number) => {
        frame.current = 0;
        const to = target.current;
        if (!to || useUi.getState().steered) return;
        const ease = jump
          ? 1
          : 1 - Math.exp(-Math.max(time - last, 0) / LAG_MS);
        last = time;
        const now = getViewport();
        const zoom = now.zoom + (READABLE - now.zoom) * ease;
        const x = (cx - now.x) / now.zoom;
        const y = (cy - now.y) / now.zoom;
        const [dx, dy] = [to.x - x, to.y - y];
        const away = Math.hypot(dx, dy) * zoom;
        const k =
          caught.current && away * (1 - ease) > LEAD ? 1 - LEAD / away : ease;
        const rest = away * (1 - k);
        if (rest <= LEAD) caught.current = true;
        void setViewport({
          x: cx - (x + dx * k) * zoom,
          y: cy - (y + dy * k) * zoom,
          zoom,
        });
        if (rest > 0.5 || Math.abs(READABLE - zoom) > 0.002)
          frame.current = requestAnimationFrame(move);
      };
      frame.current = requestAnimationFrame(move);
    },
    [width, height, reduceMotion, getViewport, setViewport],
  );
  // Endet der Ablauf, gehört die Fläche der Übersicht. Eine neue Größe rechnet mit neuer Mitte
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      target.current = undefined;
    },
    [look, active, idle],
  );

  // „Paket folgen“: angehalten meldet das Paket seine Lage nicht von selbst
  const steered = useUi((s) => s.steered);
  useEffect(() => {
    if (active && !steered && target.current) look(target.current);
  }, [active, steered, look]);

  // Schritt ohne Paket: auf sein Gerät
  useEffect(() => {
    if (!active || !step || (step.nodes.length > 1 && !reduceMotion)) return;
    const id = step.anchor ?? step.nodes.at(-1);
    if (!id) return;
    const box = getNodesBounds([id]);
    look({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  }, [active, step, reduceMotion, getNodesBounds, look]);

  return active ? look : undefined;
}

import type { Side } from "./steps";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
};

/** Umschließendes Rechteck, ohne Rechtecke keines. */
export function around(list: Box[]): Box | undefined {
  if (!list.length) return;
  const x = Math.min(...list.map((b) => b.x));
  const y = Math.min(...list.map((b) => b.y));
  return {
    x,
    y,
    w: Math.max(...list.map((b) => b.x + b.w)) - x,
    h: Math.max(...list.map((b) => b.y + b.h)) - y,
  };
}

/** Die drei Geräte nächst der Mitte, ohne Geräte die Mitte selbst. */
function canvasBox(): Box | undefined {
  const flow = document.querySelector(".react-flow");
  if (!flow) return;
  const c = boxOf(flow);
  const mid = { x: c.x + c.w / 2, y: c.y + c.h / 2 };
  const far = (b: Box) =>
    Math.hypot(b.x + b.w / 2 - mid.x, b.y + b.h / 2 - mid.y);
  const near = [...flow.querySelectorAll(".react-flow__node-device")]
    .map(boxOf)
    .sort((a, b) => far(a) - far(b))
    .slice(0, 3);
  return (
    around(near) ?? {
      x: mid.x - c.w / 6,
      y: mid.y - c.h / 6,
      w: c.w / 3,
      h: c.h / 3,
    }
  );
}

/** Rechtecke der sichtbaren Ziele. */
export function boxes(targets: string[]): Box[] {
  return targets
    .flatMap((t) =>
      t === "canvas"
        ? [canvasBox()]
        : [...document.querySelectorAll(t)].map(boxOf),
    )
    .filter((b): b is Box => !!b && b.w > 0 && b.h > 0);
}

/** Abdeckung mit runden Löchern, für `clip-path`. */
export function holes(list: Box[]) {
  const r = 14;
  const cut = list.map(({ x, y, w, h }) => {
    const k = Math.min(r, w / 2, h / 2);
    const a = `a${String(k)} ${String(k)} 0 0 1`;
    return `M${String(x + k)} ${String(y)}h${String(w - 2 * k)}${a} ${String(k)} ${String(k)}v${String(h - 2 * k)}${a} ${String(-k)} ${String(k)}h${String(2 * k - w)}${a} ${String(-k)} ${String(-k)}v${String(2 * k - h)}${a} ${String(k)} ${String(-k)}Z`;
  });
  return `path(evenodd, "M0 0H${String(window.innerWidth)}V${String(window.innerHeight)}H0Z${cut.join("")}")`;
}

const clamp = (v: number, max: number) => Math.max(12, Math.min(v, max - 12));

/** Platz für eine Blase am Ziel: erst die gewünschte Seite, sonst die nächste freie, sonst die Mitte. */
export function place(
  target: Box | undefined,
  size: { w: number; h: number },
  side: Side,
  drop = 0,
): { x: number; y: number; side?: Side } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const { w, h } = size;
  const mid = { x: (vw - w) / 2, y: (vh - h) / 2 };
  if (!target) return mid;
  const gap = 18;
  const cx = clamp(target.x + target.w / 2 - w / 2, vw - w);
  const cy = clamp(target.y + target.h / 2 - h / 2, vh - h);
  const at: Record<Side, { x: number; y: number; fits: boolean }> = {
    right: {
      x: target.x + target.w + gap,
      y: cy,
      fits: target.x + target.w + gap + w <= vw,
    },
    left: { x: target.x - gap - w, y: cy, fits: target.x - gap - w >= 0 },
    below: {
      x: cx,
      y: target.y + target.h + gap + drop,
      fits: target.y + target.h + gap + drop + h <= vh,
    },
    above: { x: cx, y: target.y - gap - h, fits: target.y - gap - h >= 0 },
  };
  const free = ([side, "below", "above", "right", "left"] as const).find(
    (s) => at[s].fits,
  );
  return free ? { x: at[free].x, y: at[free].y, side: free } : mid;
}

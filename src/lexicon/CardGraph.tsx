import { exampleTypes } from "../engine/flow/examples";
import { deviceOf } from "../engine/network/devices";
import type { Catalog, Example } from "../schema";
import type { Status } from "./status";

const H = 44;
const ROW = 74;
const GAP = 12;
const WIDTH = 408;
const PER_ROW = 3;
const MARK = { ok: "✓", missing: "✗", fault: "⚡" };
const SAID = { ok: "vorhanden", missing: "fehlt", fault: "Ausfall" };

/** Ebene im Schaubild, von der Einrichtung oben bis zu den Diensten unten. */
function levelOf(type: string, category: string) {
  if (category === "primary" || type === "erpapp" || type === "epaapp")
    return 0;
  if (category === "computer" || category === "terminal") return 1;
  if (category === "lan") return 2;
  if (type === "kon" || type === "gateway") return 3;
  return type === "vpn" || type === "internet" ? 4 : 5;
}

/** Beispielaufbau senkrecht für die schmale Karte (#657). Ohne `status` neutral. */
export function CardGraph({
  example,
  catalog,
  status,
}: {
  example: Example;
  catalog: Catalog;
  status: Status | undefined;
}) {
  const nodes = exampleTypes(example).map((id) => {
    const t = deviceOf(id, catalog);
    const cards = (example.cards[id] ?? []).map(
      (c) => deviceOf(c, catalog)?.abbr ?? c,
    );
    const own = status?.nodes.get(id);
    return {
      id,
      name: t?.abbr ?? id,
      sub: own?.note ?? (cards.length > 0 ? `mit ${cards.join(", ")}` : ""),
      state: own?.state,
      level: levelOf(id, t?.category ?? ""),
    };
  });
  const rows = [0, 1, 2, 3, 4, 5].flatMap((level) => {
    const same = nodes.filter((n) => n.level === level);
    return Array.from({ length: Math.ceil(same.length / PER_ROW) }, (_, i) =>
      same.slice(i * PER_ROW, (i + 1) * PER_ROW),
    );
  });
  const placed = rows.flatMap((row, r) => {
    const w = Math.min(160, (WIDTH - GAP * (row.length + 1)) / row.length);
    const left = (WIDTH - row.length * w - (row.length - 1) * GAP) / 2;
    return row.map((n, i) => ({
      ...n,
      w,
      x: left + i * (w + GAP),
      y: 8 + r * ROW,
    }));
  });
  const at = (id: string) => placed.find((n) => n.id === id);
  const height = rows.length * ROW - (ROW - H) + 16;
  const label = placed
    .map((n) => (n.state ? `${n.name} ${SAID[n.state]}` : n.name))
    .join(", ");

  return (
    <svg
      className="tiv-lexcard__graph"
      viewBox={`0 0 ${String(WIDTH)} ${String(height)}`}
      role="img"
      aria-label={`Schaubild: ${label}`}
    >
      {example.connections.map(([from, to], i) => {
        const [a, b] = [at(from), at(to)].sort(
          (p, q) => (p?.y ?? 0) - (q?.y ?? 0) || (p?.x ?? 0) - (q?.x ?? 0),
        );
        if (!a || !b) return null;
        const d =
          a.y === b.y
            ? `M${String(a.x + a.w / 2)} ${String(a.y + H)}C${String(a.x + a.w / 2)} ${String(a.y + H + 22)} ${String(b.x + b.w / 2)} ${String(b.y + H + 22)} ${String(b.x + b.w / 2)} ${String(b.y + H)}`
            : `M${String(a.x + a.w / 2)} ${String(a.y + H)}C${String(a.x + a.w / 2)} ${String(a.y + H + 24)} ${String(b.x + b.w / 2)} ${String(b.y - 24)} ${String(b.x + b.w / 2)} ${String(b.y)}`;
        return (
          <path key={`${from}-${to}`} d={d} data-state={status?.wires[i]} />
        );
      })}
      {placed.map((n) => (
        <g key={n.id} data-state={n.state}>
          <rect x={n.x} y={n.y} width={n.w} height={H} rx={11} />
          <text x={n.x + 10} y={n.y + (n.sub ? 19 : 27)}>
            {n.name}
          </text>
          {n.sub && (
            <text className="tiv-lexcard__sub" x={n.x + 10} y={n.y + 35}>
              {n.sub}
            </text>
          )}
          {n.state && (
            <text
              className="tiv-lexcard__mark"
              x={n.x + n.w - 8}
              y={n.y + 18}
              textAnchor="end"
            >
              {MARK[n.state]}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

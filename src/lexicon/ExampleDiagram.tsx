import type { Comparison } from "../engine/flow/compare";
import { exampleTypes } from "../engine/flow/examples";
import type { Catalog, Example } from "../schema";
import { deviceOf } from "../engine/network/devices";

const H = 44;
const ROW = 70;
const GAP = 34;
const TOP = 30;
/** Abstand der Geräte außerhalb von Einrichtung und TI. */
const APART = 24;

const GROUPS = {
  site: "In der Einrichtung",
  ti: "TI",
  patient: "Versicherte",
} as const;

/** Gehören weder zur Einrichtung noch zur TI und stehen deshalb am Ende ihrer Spalte. */
const OUTSIDE = ["kk", "cardlink"];

/** Spalte im Schaubild, von der Einrichtung links bis zu den Diensten rechts. */
function columnOf(type: string, category: string) {
  if (["primary", "computer", "terminal"].includes(category)) return 0;
  if (category === "lan") return 1;
  if (type === "erpapp" || type === "epaapp") return 0;
  if (type === "kon" || type === "gateway") return 2;
  return type === "vpn" || type === "internet" ? 3 : 4;
}

function groupOf(type: string, category: string) {
  if (type === "erpapp" || type === "epaapp") return "patient";
  if (OUTSIDE.includes(type) || type === "internet" || type === "gateway")
    return undefined;
  return columnOf(type, category) < 3 ? "site" : "ti";
}

/** Beispielaufbau als Schaubild (#506). Die Nummern stehen auch in der Liste der Verbindungen. */
export function ExampleDiagram({
  example,
  catalog,
  dotOf,
  own,
}: {
  example: Example;
  catalog: Catalog;
  dotOf: (category: string) => string;
  /** Abgleich mit dem eigenen Aufbau (#504): Fehlendes ist gestrichelt. */
  own?: Comparison;
}) {
  const nodes = exampleTypes(example).map((id) => {
    const t = deviceOf(id, catalog);
    const category = t?.category ?? "";
    const cards = (example.cards[id] ?? []).map(
      (c) => deviceOf(c, catalog)?.abbr ?? c,
    );
    return {
      id,
      category,
      name: t?.abbr ?? id,
      sub: cards.length > 0 ? `mit ${cards.join(", ")}` : "",
      column: columnOf(id, category),
    };
  });
  type Item = (typeof nodes)[number];

  // Je Spalte stehen verbundene Geräte direkt untereinander
  const columns = [0, 1, 2, 3, 4]
    .map((c) => {
      const own = nodes.filter((n) => n.column === c);
      const out: Item[] = [];
      const add = (n: Item) => {
        if (out.includes(n)) return;
        out.push(n);
        for (const [a, b] of example.connections) {
          const other = a === n.id ? b : b === n.id ? a : undefined;
          const next = own.find((x) => x.id === other);
          if (next) add(next);
        }
      };
      const last = [
        ...OUTSIDE,
        ...example.connections.filter((x) => x.includes("kk")).flat(),
      ];
      own.filter((n) => !last.includes(n.id)).forEach(add);
      own.forEach(add);
      return out;
    })
    .filter((c) => c.length > 0);

  const rows = Math.max(...columns.map((c) => c.length));
  const apart = nodes.some((n) => OUTSIDE.includes(n.id)) ? APART : 0;
  const height = TOP + rows * ROW + apart;
  let x = 14;
  const placed = columns.flatMap((column) => {
    const w = Math.max(
      ...column.map(
        (n) => 34 + Math.max(n.name.length * 7.4, n.sub.length * 6),
      ),
    );
    const left = x;
    x += w + GAP;
    const top = TOP + ((rows - column.length) * ROW) / 2;
    return column.map((n, i) => ({
      ...n,
      x: left,
      w,
      y: top + i * ROW + (OUTSIDE.includes(n.id) ? APART : 0),
    }));
  });
  const width = x - GAP + 14;
  const middle = TOP + ((rows - 1) * ROW + H) / 2;
  const at = (id: string) => placed.find((n) => n.id === id);

  const bands = (["site", "ti", "patient"] as const).flatMap((g) => {
    const own = placed.filter((n) => groupOf(n.id, n.category) === g);
    if (own.length === 0) return [];
    const left = Math.min(...own.map((n) => n.x)) - 12;
    const top = Math.min(...own.map((n) => n.y)) - 28;
    return [
      {
        g,
        left,
        top,
        w: Math.max(...own.map((n) => n.x + n.w)) + 12 - left,
        h: Math.max(...own.map((n) => n.y)) + H + 12 - top,
      },
    ];
  });

  return (
    <svg
      className="tiv-lex__diagram"
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      style={{ maxWidth: width * 1.15 }}
      role="img"
      aria-label={`Schaubild mit ${placed.map((n) => n.name).join(", ")}. Die Verbindungen stehen in der Liste darunter.`}
    >
      {bands.map((b) => (
        <g key={b.g} data-group={b.g}>
          <rect x={b.left} y={b.top} width={b.w} height={b.h} rx={18} />
          <text x={b.left + 12} y={b.top + 18}>
            {GROUPS[b.g]}
          </text>
        </g>
      ))}
      {example.connections.map(([from, to], i) => {
        const [a, b] = [at(from), at(to)].sort(
          (p, q) => (p?.x ?? 0) - (q?.x ?? 0) || (p?.y ?? 0) - (q?.y ?? 0),
        );
        if (!a || !b) return null;
        const same = a.x === b.x;
        const [x1, y1] = same
          ? [a.x + a.w / 2, a.y + H]
          : [a.x + a.w, a.y + H / 2];
        const [x2, y2] = same ? [b.x + b.w / 2, b.y] : [b.x, b.y + H / 2];
        // Überspringt die Linie eine Spalte, läuft sie auf der äußeren Zeile daran vorbei
        const far = !same && x2 - x1 > GAP + 1;
        const outer = Math.abs(y1 - middle) > Math.abs(y2 - middle);
        const run = far ? (outer ? y1 : y2) : (y1 + y2) / 2;
        const [r1, r2] = !far
          ? [x1, x2]
          : outer
            ? [x2 - GAP, x2]
            : [x1, x1 + GAP];
        const bend = (r1 + r2) / 2;
        const mx = far ? (outer ? x1 + r1 : r2 + x2) / 2 : bend;
        const my = run;
        const d = [
          `M${String(x1)} ${String(y1)}H${String(r1)}`,
          `C${String(bend)} ${String(y1)} ${String(bend)} ${String(y2)} ${String(r2)} ${String(y2)}`,
          `H${String(x2)}`,
        ].join("");
        return (
          <g
            key={`${from}-${to}`}
            className="tiv-lex__wire"
            data-missing={own?.missingConnections.has(i) || undefined}
          >
            <path d={d} />
            <circle cx={mx} cy={my} r={9.5} />
            <text x={mx} y={my + 4}>
              {i + 1}
            </text>
          </g>
        );
      })}
      {placed.map((n) => (
        <g
          key={n.id}
          className="tiv-lex__device"
          data-missing={own?.missingTypes.has(n.id) || undefined}
        >
          <rect x={n.x} y={n.y} width={n.w} height={H} rx={11} />
          <rect
            className="tiv-lex__devicedot"
            x={n.x + 10}
            y={n.y + (n.sub ? 11 : 18)}
            width={8}
            height={8}
            rx={2.5}
            style={{ fill: dotOf(n.category) }}
          />
          <text x={n.x + 24} y={n.y + (n.sub ? 19 : 26.5)}>
            {n.name}
          </text>
          {n.sub && (
            <text className="tiv-lex__devicesub" x={n.x + 24} y={n.y + 34}>
              {n.sub}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

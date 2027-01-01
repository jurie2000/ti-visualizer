import type { Comparison } from "../engine/flow/compare";
import { exampleTypes } from "../engine/flow/examples";
import { deviceOf } from "../engine/network/devices";
import type { Catalog, Expr, Topology } from "../schema";

export type State = "ok" | "missing" | "fault";

export interface Status {
  nodes: Map<string, { state: State; note?: string }>;
  /** Je Verbindung des Beispiels, gleiche Reihenfolge. */
  wires: State[];
}

/** Karten, an denen die Bedingung scheitert; eine erfüllte Alternative zählt als Ganzes. */
const failing = (
  e: Expr,
  own: Comparison,
): Extract<Expr, { card: unknown }>[] =>
  !own.reasonFor(e)
    ? []
    : "card" in e
      ? [e]
      : "any" in e
        ? e.any.flatMap((x) => failing(x, own))
        : "all" in e
          ? e.all.flatMap((x) => failing(x, own))
          : [];

/** Zustand jedes Teils im Schaubild, gemessen am eigenen Aufbau (#657). */
export function diagramStatus(
  action: Catalog["actions"][number],
  own: Comparison,
  topology: Topology,
  catalog: Catalog,
): Status {
  const typeOf = (id: string) => topology.nodes.find((n) => n.id === id)?.type;
  const out = (type: string) => {
    const same = topology.nodes.filter((n) => n.type === type);
    return same.length > 0 && same.every((n) => n.fault);
  };
  const nodes: Status["nodes"] = new Map(
    exampleTypes(own.example).map((type) => [
      type,
      {
        state: own.missingTypes.has(type)
          ? "missing"
          : out(type)
            ? "fault"
            : "ok",
      },
    ]),
  );
  for (const e of failing(action.requires, own)) {
    const somewhere = topology.nodes.some((n) =>
      n.cards?.some((c) => c.kind === e.card),
    );
    // Fehlt anderes, ist eine gesteckte Karte nur deshalb unerreichbar
    if (
      somewhere &&
      (own.missingTypes.size > 0 || own.missingConnections.size > 0)
    )
      continue;
    const note = `${deviceOf(e.card, catalog)?.abbr ?? e.card} ${somewhere ? "prüfen" : "fehlt"}`;
    for (const [type, cards] of Object.entries(own.example.cards))
      if (nodes.has(type) && (cards as string[]).includes(e.card))
        nodes.set(type, { state: "missing", note });
  }
  const wires = own.example.connections.map(([a, b], i): State => {
    if (own.missingConnections.has(i)) return "missing";
    const between = topology.edges.filter((edge) => {
      const [x, y] = edge.ends.map((end) => typeOf(end.node));
      return (x === a && y === b) || (x === b && y === a);
    });
    return between.length > 0 && between.every((edge) => edge.fault)
      ? "fault"
      : "ok";
  });
  return { nodes, wires };
}

import type { AnyCard, Catalog, Example, Topology } from "../../schema";
import type { CardKind } from "../network/cards";
import { autoPorts } from "../network/rules";

const SIM_DATE = "2026-11-01";
const EXPIRES = "2030-12-31";

/** Gerätetypen eines Beispielaufbaus in der Reihenfolge ihrer Verbindungen. */
export const exampleTypes = (x: Example) => [...new Set(x.connections.flat())];

/** Beispielaufbau als Topologie (#507). Die ID eines Geräts ist sein Typ. */
export function exampleTopology(x: Example, catalog: Catalog): Topology {
  const types = exampleTypes(x);
  const software = types.find((t) =>
    ["pvs", "kis", "avs", "pflege"].includes(t),
  );
  const card = (kind: CardKind, holder: string): AnyCard => {
    const base = { id: `${holder}-${kind}`, expires: EXPIRES };
    if (kind === "egk") return { ...base, kind, pinActive: true };
    if (kind === "hsmb")
      return { ...base, kind, ...(software && { software }) };
    return { ...base, kind, unlocked: true };
  };
  const topology: Topology = {
    name: "Beispielaufbau",
    description: "",
    simDate: SIM_DATE,
    zones: [],
    edges: [],
    nodes: types.map((type) => ({
      id: type,
      type,
      position: { x: 0, y: 0 },
      fault: false,
      ...(x.cards[type] && {
        cards: x.cards[type].map((kind) => card(kind, type)),
      }),
    })),
  };
  for (const [a, b] of x.connections) {
    const ports = autoPorts(topology, a, b, catalog);
    if (ports)
      topology.edges.push({
        id: `${a}-${b}`,
        fault: false,
        ends: [
          { node: a, port: ports.a },
          { node: b, port: ports.b },
        ],
      });
  }
  return topology;
}

/** Derselbe Beispielaufbau mit TI-Gateway: ohne Konnektor und VPN-Zugangsdienst (Regelwerk 6.0). */
export const withGateway = (x: Example): Example => ({
  ...x,
  connections: x.connections
    .filter(([a, b]) => !(a === "kon" && b === "vpn"))
    .map(([a, b]) => {
      const swap = (t: string) => (t === "kon" || t === "vpn" ? "gateway" : t);
      return [swap(a), swap(b)];
    }),
});

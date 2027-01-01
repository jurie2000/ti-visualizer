import type { Node, Topology } from "../../schema";
import { deviceOf, hasCapability, type DeviceCatalog } from "./devices";

type Role =
  | "local"
  | "cloud"
  | "net"
  | "zugang"
  | "internet"
  | "vpn"
  | "zentral"
  | "zeta"
  | "end";

const HOME_ROLES: Role[] = ["local", "cloud", "net", "zugang"];
const SEPARATORS: Role[] = ["internet", "vpn", "zentral", "zeta"];

export function roleOf(node: Node, catalog: DeviceCatalog): Role {
  const t = deviceOf(node.type, catalog);
  if (!t) return "end";
  if (t.capabilities.includes("zugang")) return "zugang";
  if (
    t.id === "internet" ||
    t.id === "vpn" ||
    t.id === "zentral" ||
    t.id === "zeta"
  )
    return t.id;
  if (t.id === "cloud") return "cloud";
  if (t.category === "lan") return "net";
  return t.category === "primary" || t.category === "computer"
    ? "local"
    : "end";
}

/**
 * Das System eines oder mehrerer Geräte (Regelwerk 4.4, #229): alles, was über
 * Kanten zusammenhängt, nur über eigene Geräte (`HOME_ROLES`). Internet, VPN-Zugangsdienst,
 * Zentrales Netz und ZETA Guard trennen Systeme. Ausfälle zählen nicht.
 */
export function systemOf(
  topology: Topology,
  ids: string[],
  catalog: DeviceCatalog,
): Set<string> {
  const byId = new Map(topology.nodes.map((n) => [n.id, n]));
  const adj = new Map<string, string[]>();
  for (const e of topology.edges) {
    const [a, b] = e.ends;
    for (const [x, y] of [
      [a.node, b.node],
      [b.node, a.node],
    ] as const) {
      const list = adj.get(x);
      if (list) list.push(y);
      else adj.set(x, [y]);
    }
  }
  const system = new Set(ids.filter((id) => byId.has(id)));
  for (const id of system) {
    const role = roleOf(byId.get(id) as Node, catalog);
    // Nicht `!HOME_ROLES`: ein Kartenterminal (Rolle end) als Startknoten läuft in sein System hinein.
    if (SEPARATORS.includes(role)) continue;
    for (const o of adj.get(id) ?? []) {
      const n = byId.get(o);
      if (n && HOME_ROLES.includes(roleOf(n, catalog))) system.add(o);
    }
  }
  return system;
}

/** Zugang, zu dem ein Kartenterminal gehört: `pairedWith`, sonst der direkt verbundene, sonst der einzige im System, danach auf der Canvas (Vereinfachung, nicht im Regelwerk 6.0). */
export function zugangOf(
  topology: Topology,
  terminalId: string,
  catalog: DeviceCatalog,
): string | undefined {
  const byId = new Map(topology.nodes.map((n) => [n.id, n]));
  const isZugang = (id: string | undefined) => {
    const n = id ? byId.get(id) : undefined;
    return n !== undefined && roleOf(n, catalog) === "zugang";
  };
  const system = systemOf(topology, [terminalId], catalog);
  const inSystem = topology.nodes.filter(
    (n) => system.has(n.id) && roleOf(n, catalog) === "zugang",
  );
  const paired = byId.get(terminalId)?.config?.pairedWith;
  // Ein Pairing mit einem Zugang außerhalb des Systems gilt nicht, wenn das System einen eigenen hat (#229).
  if (paired !== undefined && !(inSystem.length > 0 && !system.has(paired)))
    return isZugang(paired) ? paired : undefined;
  for (const e of topology.edges) {
    const [a, b] = e.ends;
    if (a.node === terminalId && isZugang(b.node)) return b.node;
    if (b.node === terminalId && isZugang(a.node)) return a.node;
  }
  // Normalfall: nur ein Zugang im System des Terminals, sonst auf der ganzen Canvas (#229).
  const only =
    inSystem.length > 0
      ? inSystem
      : topology.nodes.filter((n) => roleOf(n, catalog) === "zugang");
  return only.length === 1 ? only[0]?.id : undefined;
}

/** Kartenterminals, die bei mehreren Zugängen zu keinem gehören (P-39, #671). */
export function unassignedTerminals(
  topology: Topology,
  catalog: DeviceCatalog,
): Node[] {
  const zugaenge = topology.nodes.filter(
    (n) => roleOf(n, catalog) === "zugang",
  );
  if (zugaenge.length < 2) return [];
  return topology.nodes.filter(
    (n) =>
      hasCapability(n.type, catalog, "cardSlots") &&
      hasCapability(n.type, catalog, "netConfig:terminal") &&
      zugangOf(topology, n.id, catalog) === undefined,
  );
}

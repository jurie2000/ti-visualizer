import type { Node, Topology } from "../../schema";
import { deviceOf, type DeviceCatalog } from "./devices";

type Nodes = Pick<Topology, "nodes">;

/** „ 2“, sobald es mehrere gleichartige Geräte ohne eigenen Namen gibt, sonst leer. */
function numberOf({ nodes }: Nodes, node: Node) {
  const twins = nodes.filter((n) => n.type === node.type && !n.label);
  return !node.label && twins.length > 1
    ? ` ${String(twins.findIndex((n) => n.id === node.id) + 1)}`
    : "";
}

/** Name eines Geräts, überall gleich (#560). Interne IDs erscheinen nie. */
export function deviceName(
  topology: Nodes,
  catalog: DeviceCatalog,
  id: string,
) {
  const node = topology.nodes.find((n) => n.id === id);
  if (!node) return "Gerät";
  const type = deviceOf(node.type, catalog);
  return node.label ?? `${type?.name ?? "Gerät"}${numberOf(topology, node)}`;
}

/** Kurzname in einer Zeile für enge Stellen, etwa „eHealth-KT AP-1“. */
export function shortName(topology: Nodes, catalog: DeviceCatalog, id: string) {
  const node = topology.nodes.find((n) => n.id === id);
  if (!node) return "Gerät";
  const { title, sub } = tileText(topology, catalog, node);
  return `${title} ${sub}`.trim();
}

/** Zeilen der Kachel: Kurzname, darunter der Rest des Namens, etwa der Arbeitsplatz (#561). */
export function tileText(topology: Nodes, catalog: DeviceCatalog, node: Node) {
  const type = deviceOf(node.type, catalog);
  const abbr = type?.abbr ?? "Gerät";
  const label = node.label ?? "";
  const known = [type?.name ?? abbr, abbr].find((x) =>
    `${label} `.startsWith(`${x} `),
  );
  return {
    title: `${abbr}${numberOf(topology, node)}`,
    sub: label.slice(known?.length ?? 0).trim(),
  };
}

/** Erste freie ID `prefix-n` unter Geräten, Verbindungen und Zonen. */
export const freeId = (prefix: string, t: Topology) => {
  const used = new Set([...t.nodes, ...t.edges, ...t.zones].map((e) => e.id));
  let n = 1;
  while (used.has(`${prefix}-${String(n)}`)) n++;
  return `${prefix}-${String(n)}`;
};

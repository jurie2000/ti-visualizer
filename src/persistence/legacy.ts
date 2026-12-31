import { isObject, type Finding } from "./findings";

/**
 * Den Highspeed-Konnektor gibt es nicht mehr (Issue #211): Knoten werden zu
 * TI-Gateways, deren Kantenenden an `lan0`/`lan1` zu `lan`. `replacedAt`
 * hält die Listenpositionen, damit der Hinweis nur für angenommene Knoten kommt.
 */
export function replaceHskon(raw: Record<string, unknown>): {
  raw: Record<string, unknown>;
  replacedAt: Set<number>;
} {
  const old = new Set<string>();
  const replacedAt = new Set<number>();
  const nodes = (raw.nodes as unknown[]).map((n, i) => {
    if (!isObject(n) || n.type !== "hskon") return n;
    if (typeof n.id === "string") old.add(n.id);
    replacedAt.add(i);
    return { ...n, type: "gateway" };
  });
  const edges = (raw.edges as unknown[]).map((e) =>
    isObject(e) && Array.isArray(e.ends)
      ? {
          ...e,
          ends: e.ends.map((end: unknown) =>
            isObject(end) &&
            typeof end.node === "string" &&
            old.has(end.node) &&
            (end.port === "lan0" || end.port === "lan1")
              ? { ...end, port: "lan" }
              : end,
          ),
        }
      : e,
  );
  return { raw: { ...raw, nodes, edges }, replacedAt };
}

const IP_FIELDS = [
  "ip",
  "mask",
  "gateway",
  "dns",
  "dhcp",
  "dhcpServer",
  "routeTI",
];

/** IP-Einstellungen gibt es nicht mehr (#550): ein Hinweis statt einer Warnung je Feld. */
export function dropIpFields(
  raw: Record<string, unknown>,
  add: (f: Finding) => void,
): Record<string, unknown> {
  let count = 0;
  const nodes = (raw.nodes as unknown[]).map((n) => {
    if (!isObject(n) || !isObject(n.config)) return n;
    const kept = Object.entries(n.config).filter(
      ([k]) => !IP_FIELDS.includes(k),
    );
    if (kept.length === Object.keys(n.config).length) return n;
    count += 1;
    return { ...n, config: Object.fromEntries(kept) };
  });
  if (count === 0) return raw;
  add({
    severity: "Hinweis",
    code: "ipEntfallen",
    message: `IP-Einstellungen gibt es in der App nicht mehr. Sie wurden bei ${count === 1 ? "einem Gerät" : `${String(count)} Geräten`} nicht übernommen.`,
  });
  return { ...raw, nodes };
}

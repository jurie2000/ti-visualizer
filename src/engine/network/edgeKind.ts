import { isWlan } from "./rules";
import { shortName } from "./names";
import type { Catalog, Edge, Topology } from "../../schema";
import { deviceOf, matches } from "./devices";

/** Verbindungsarten mit eigenem Linienstil (Tokens `--tiv-edge-…`). */
export type EdgeKind =
  "phys" | "usb" | "tcp" | "vpn" | "wlan" | "inet" | "host";

interface Described {
  kind: EdgeKind;
  /** Kurztext an der Kante. */
  label: string;
  /** Satz für Screenreader. */
  description: string;
}

const KIND_NAME: Record<EdgeKind, string> = {
  phys: "Kabel",
  usb: "USB",
  tcp: "TCP/TLS",
  vpn: "VPN",
  wlan: "WLAN",
  inet: "Internet",
  host: "läuft auf",
};

/** Protokolle zwischen zwei Gerätetypen, die Reihenfolge der Enden zählt nicht (Regelwerk 3). */
export const protocolsBetween = (x: string, y: string, catalog: Catalog) =>
  catalog.protocols.protocols.filter(
    (p) =>
      (matches(p.a, x, catalog) && matches(p.b, y, catalog)) ||
      (matches(p.a, y, catalog) && matches(p.b, x, catalog)),
  );

/**
 * Kabel zwischen Endgeräten, für die das Regelwerk (3) ein TLS-Protokoll kennt,
 * ist eine TCP/TLS-Verbindung. Kabel zu Netzgeräten (Switch, Router)
 * bleiben physisch.
 */
function carriesTls(x: string, y: string, catalog: Catalog): boolean {
  const isLan = (t: string) => deviceOf(t, catalog)?.category === "lan";
  if (isLan(x) || isLan(y)) return false;
  return protocolsBetween(x, y, catalog).some((p) => p.tls === true);
}

/** Ordnet eine Kante nach den Anschlussarten ihrer Enden einer Verbindungsart zu (A-4: wifi = WLAN). */
export function describeEdge(
  edge: Edge,
  topology: Topology,
  catalog: Catalog,
  selected = false,
): Described {
  const ends = edge.ends.map((end) => {
    const node = topology.nodes.find((n) => n.id === end.node);
    const device = deviceOf(node?.type, catalog);
    const port = device?.ports.find((p) => p.id === end.port);
    return {
      device: shortName(topology, catalog, end.node),
      port: port?.name ?? end.port,
      kind: port?.kind,
      type: node?.type ?? "",
    };
  });
  const has = (k: string) => ends.some((e) => e.kind === k);
  const both = (k: string) => ends.every((e) => e.kind === k);

  const [a, b] = ends;
  const types = ends.map((e) => e.type);
  const kind: EdgeKind = both("host")
    ? "host"
    : both("web")
      ? "inet"
      : isWlan(edge, topology, catalog)
        ? "wlan"
        : both("tun")
          ? "vpn"
          : ends.some(
                (e) =>
                  (e.type === "gateway" && e.kind !== "wan") ||
                  e.type === "konrz",
              ) &&
              (types.includes("switch") || types.includes("router"))
            ? "vpn" // Regelwerk 3, Regel 2a (Protokoll prot-switch-gateway); WAN-Kante alter Dateien bleibt Kabel
            : types.includes("gateway") &&
                both("ti") &&
                !types.includes("zentral")
              ? "vpn" // Regelwerk 3, Regel 2b: Tunnel des Zugangsmoduls zum Fachdienst (#254)
              : types.includes("gateway") &&
                  types.includes("internet") &&
                  has("wan")
                ? "vpn" // Regelwerk 3, Regel 2c: ab dem Internet immer VPN zum Gateway (#256)
                : has("net")
                  ? "inet"
                  : both("ti") || both("app")
                    ? "tcp"
                    : has("usb")
                      ? "usb"
                      : a && b && carriesTls(a.type, b.type, catalog)
                        ? "tcp"
                        : "phys";

  const ports = a && b ? `${a.port} ↔ ${b.port}` : "";
  const label =
    kind === "phys" || kind === "usb" || kind === "wlan"
      ? ports
      : KIND_NAME[kind];
  const fault = edge.fault ? ", gestört" : "";
  return {
    kind,
    label,
    description: `Verbindung ${a?.device ?? ""} zu ${b?.device ?? ""}, ${KIND_NAME[kind]}, ${ports}${fault}${selected ? ", ausgewählt" : ""}`,
  };
}

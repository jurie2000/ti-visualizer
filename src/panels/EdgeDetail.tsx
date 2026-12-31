import type { ReactNode } from "react";
import { describeEdge, protocolsBetween } from "../engine/network/edgeKind";
import type { Catalog, Edge, Topology } from "../schema";
import { Sources } from "./Sources";

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </>
  );
}

export const endsOf = (edge: Edge, topology: Topology) =>
  edge.ends.map((e) => topology.nodes.find((n) => n.id === e.node));

export function EdgeDetail({
  edge,
  topology,
  catalog,
}: {
  edge: Edge;
  topology: Topology;
  catalog: Catalog;
}) {
  const [x, y] = endsOf(edge, topology);
  const kind = describeEdge(edge, topology, catalog).kind;
  const rows = x && y ? protocolsBetween(x.type, y.type, catalog) : [];
  return (
    <>
      <p className="tiv-dbody">
        Über diese Kante läuft der Datenverkehr zwischen den beiden Geräten.
        Verbindungen sind ungerichtet.
      </p>
      <dl className="tiv-detail__facts">
        <Row name="Verbindungsart">
          {catalog.protocols.connectionKinds.find((k) => k.id === kind)?.name ??
            kind}
        </Row>
        <Row name="Zustand">{edge.fault ? "Getrennt" : "Verbunden"}</Row>
      </dl>
      {rows.length === 0 && (
        <p>Für diese Verbindung ist kein Protokoll belegt.</p>
      )}
      {rows.map((p) => (
        <section key={p.id} aria-label={`Protokoll ${p.label}`}>
          <h4>{p.label}</h4>
          <dl className="tiv-detail__facts">
            <Row name="Protokoll und Datenformat">{p.protocol}</Row>
            {p.netPort !== null && (
              <Row name="Netzport">
                {p.netPort}
                {p.netPortStatus ? ` (${p.netPortStatus})` : ""}
              </Row>
            )}
            {p.tls !== null && <Row name="TLS">{p.tls ? "ja" : "nein"}</Row>}
            <Row name="Status">{p.status}</Row>
          </dl>
          <Sources entry={p} catalog={catalog} />
        </section>
      ))}
    </>
  );
}

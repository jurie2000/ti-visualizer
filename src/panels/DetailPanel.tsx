import {
  BookOpen,
  Cable,
  ChevronRight,
  Square,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import {
  FALLBACK_ICON,
  ICONS,
  KIND_ICON,
  categoryColor,
  zoneColor,
} from "../ui/deviceStyle";
import { NODE_SIZE } from "../engine/plan/sizes";
import { describeEdge } from "../engine/network/edgeKind";
import { containedNodes, KIND_NAME, zoneName } from "../engine/plan/zones";
import { availableActions } from "../engine/flow/actions";
import { runChecks } from "../engine/network/checks";
import type { Catalog, Node, Topology, Zone } from "../schema";
import {
  useCatalog,
  useLexicon,
  useTopology,
  useUi,
  type Selection,
} from "../store";
import { Button } from "../ui/Button";
import { Actions, ZoneActions } from "./Actions";
import { CardSlots } from "./CardSlots";
import { ConfigForm } from "./ConfigForm";
import { DeviceTabs } from "./DeviceTabs";
import { EdgeDetail, endsOf } from "./EdgeDetail";
import { PortList } from "./PortList";
import { Sources } from "./Sources";
import { deviceName } from "../engine/network/names";
import { ZoneForm } from "./ZoneForm";
import { deviceOf } from "../engine/network/devices";

interface Head {
  Icon: LucideIcon;
  color: string;
  kicker: string;
}

/**
 * Kopf des Detailpanels (Mockup: Symbol-Kachel, Kicker, Titel, Schließen).
 * Die Überschrift steht immer an derselben Stelle: ein dauerhaftes Element trägt allein die Live-Ansage (D10).
 */
function Titled({
  title,
  head,
  children,
}: {
  title: string;
  head?: Head | undefined;
  children: ReactNode;
}) {
  return (
    <>
      <div className="tiv-dhead">
        {head && (
          <span
            className="tiv-dhead__tile"
            style={{ "--tile": head.color } as CSSProperties}
          >
            <head.Icon size={24} aria-hidden="true" />
          </span>
        )}
        <div className="tiv-dhead__text">
          {head && <span className="tiv-dhead__kicker">{head.kicker}</span>}
          <h3 aria-live="polite">{title}</h3>
        </div>
        {head && (
          <button
            type="button"
            className="tiv-dhead__close"
            aria-label="Auswahl aufheben"
            onClick={() => {
              useUi.getState().select(undefined);
            }}
          >
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="tiv-card__body">{children}</div>
    </>
  );
}

/** Regelverstoß-Kasten (Mockup `detailWarn`): Fehler und Warnungen der Prüfregeln, Text statt nur Farbe. */
function Violations({ names }: { names: string[] }) {
  if (names.length === 0) return null;
  return (
    <div className="tiv-dwarn" role="group" aria-label="Regelverstoß">
      <TriangleAlert size={18} aria-hidden="true" />
      <span>
        <strong>Regelverstoß</strong>
        {names.join(" · ")}
      </span>
    </div>
  );
}

function DeviceDetail({
  node,
  catalog,
  topology,
}: {
  node: Node;
  catalog: Catalog;
  topology: Topology;
}) {
  const type = deviceOf(node.type, catalog);
  return (
    <>
      {type?.description && <p className="tiv-dbody">{type.description}</p>}
      {type && (
        <div className="tiv-dactions">
          <Button
            className="tiv-btn--ghost"
            onClick={() => {
              useLexicon.getState().show("komponenten", type.id);
            }}
          >
            <BookOpen size={18} aria-hidden="true" />
            Im Lexikon nachlesen
            <ChevronRight size={16} aria-hidden="true" />
          </Button>
        </div>
      )}
      <PortList node={node} topology={topology} catalog={catalog} />
      <CardSlots node={node} catalog={catalog} />
      <ConfigForm node={node} />
      {type && <Sources entry={type} catalog={catalog} />}
    </>
  );
}

/** Geräte in der Zone (Mockup „Geräte darin“): Klick wählt das Gerät. In einer Ellipse zählt das Rechteck. */
function ZoneMembers({
  zone,
  topology,
  catalog,
}: {
  zone: Zone;
  topology: Topology;
  catalog: Catalog;
}) {
  const inside = containedNodes(zone, topology.nodes, NODE_SIZE);
  // Ein Gebäude nennt stattdessen seine Stockwerke
  if (inside.length === 0 || zone.kind === "gebaeude") return null;
  return (
    <section aria-label="Geräte darin">
      <h4>Geräte darin</h4>
      <div className="tiv-group">
        {inside.map((n) => {
          const type = deviceOf(n.type, catalog);
          const Icon = ICONS[type?.icon ?? ""] ?? FALLBACK_ICON;
          return (
            <button
              key={n.id}
              type="button"
              className="tiv-row"
              onClick={() => {
                useUi.getState().select({ kind: "node", id: n.id });
              }}
            >
              <span>
                <Icon
                  size={18}
                  aria-hidden="true"
                  color={categoryColor(type?.category ?? "")}
                />
                {deviceName(topology, catalog, n.id)}
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </section>
  );
}

function Body({ sel }: { sel: Selection }) {
  const topology = useTopology((s) => s.topology);
  const catalog = useCatalog((s) => s.catalog);
  const space = useUi((s) => s.view.space);
  let title = "Auswahl";
  let head: Head | undefined;
  let violations: string[] = [];
  let actions: ReactNode;
  let found = false;
  let content: ReactNode = (
    <p className="tiv-dbody">
      Wähle ein Gerät, eine Verbindung oder eine Zone. Hier startest du dann
      auch die Aktionen eines Geräts.
    </p>
  );
  const violated = (
    pick: (f: { nodes: string[]; edges: string[] }) => boolean,
  ) =>
    runChecks(topology, catalog)
      .filter((f) => f.severity !== "Hinweis" && pick(f))
      .map((f) => f.name);
  if (sel?.kind === "node") {
    const node = topology.nodes.find((n) => n.id === sel.id);
    if (node) {
      found = true;
      const type = deviceOf(node.type, catalog);
      title = deviceName(topology, catalog, node.id);
      head = {
        Icon: ICONS[type?.icon ?? ""] ?? FALLBACK_ICON,
        color: categoryColor(type?.category ?? ""),
        kicker:
          catalog.categories.find((c) => c.id === type?.category)?.name ??
          "Gerät",
      };
      violations = violated((f) => f.nodes.includes(node.id));
      actions = <Actions kind="node" id={node.id} fault={node.fault} />;
      content = (
        <DeviceDetail node={node} catalog={catalog} topology={topology} />
      );
      // In 3D stehen die Aktionen in der linken Leiste (R-20)
      const offered = space ? [] : availableActions(node, topology, catalog);
      if (offered.length > 0)
        content = (
          // key: ein anderes Gerät beginnt wieder bei „Aktionen“
          <DeviceTabs key={node.id} nodeId={node.id} actions={offered}>
            {content}
          </DeviceTabs>
        );
    }
  } else if (sel?.kind === "edge") {
    const edge = topology.edges.find((e) => e.id === sel.id);
    if (edge) {
      found = true;
      title = endsOf(edge, topology)
        .map((n) => deviceName(topology, catalog, n?.id ?? ""))
        .join(" ↔ ");
      head = {
        Icon: Cable,
        color: `var(--tiv-edge-${describeEdge(edge, topology, catalog).kind}, var(--color-neutral-600))`,
        kicker: "Verbindung",
      };
      violations = violated((f) => f.edges.includes(edge.id));
      actions = (
        <Actions
          kind="edge"
          id={edge.id}
          fault={edge.fault}
          routed={!!edge.waypoints?.length}
        />
      );
      content = (
        <EdgeDetail edge={edge} topology={topology} catalog={catalog} />
      );
    }
  } else if (sel?.kind === "zone") {
    const zone = topology.zones.find((z) => z.id === sel.id);
    if (zone) {
      found = true;
      title = zoneName(zone);
      head = {
        Icon: zone.kind ? KIND_ICON[zone.kind] : Square,
        color: zoneColor(zone.tone),
        kicker: zone.kind ? KIND_NAME[zone.kind] : "Zone",
      };
      actions = <ZoneActions zone={zone} />;
      content = (
        <>
          {/* key: eine andere Zone beginnt mit frischen Eingaben */}
          <ZoneForm key={zone.id} zone={zone} />
          <ZoneMembers zone={zone} topology={topology} catalog={catalog} />
        </>
      );
    }
  }
  if (sel?.kind === "multi") {
    found = true;
    // Nach Löschen oder Rückgängig können IDs fehlen
    const count = topology.nodes.filter((n) => sel.ids.includes(n.id)).length;
    title = `${String(count)} Geräte ausgewählt`;
    content = <p>Ziehen verschiebt alle gemeinsam.</p>;
  }
  if (sel && !found) content = <p>Die Auswahl gibt es nicht mehr.</p>;
  return (
    <Titled title={title} head={head}>
      <Violations names={violations} />
      {content}
      {actions}
    </Titled>
  );
}

/** Detailpanel (FR-11): zeigt die Auswahl; Einblenden und Anheften übernimmt `SidePanel` (T-711). */
export function DetailPanel() {
  const selection = useUi((s) => s.selection);
  return (
    <div id="tiv-detail-body" className="tiv-sheet">
      <Body sel={selection} />
    </div>
  );
}

import type { z } from "zod";
import { plugCard } from "../engine/network/cards";
import { validateConnection } from "../engine/network/rules";
import {
  Edge,
  Node,
  Scenario,
  Zone,
  configVariantOf,
  configVariants,
  type Catalog,
  type Topology,
} from "../schema";
import { dropped, safe, type Finding } from "./findings";
import { dropIpFields, replaceHskon } from "./legacy";

const KINDS = {
  Node: "Gerät",
  Edge: "Verbindung",
  Zone: "Zone",
  Scenario: "Szenario",
} as const;

type NodeT = z.infer<typeof Node>;
type ScenarioT = z.infer<typeof Scenario>;
type EdgeT = z.infer<typeof Edge>;
type ZoneT = z.infer<typeof Zone>;

/** Elementweise Prüfung mit Katalog. Gibt eine bereinigte Topologie zurück (noch nicht als Ganzes geprüft). */
export function build(
  rawIn: Record<string, unknown>,
  meta: { name: string; description: string; simDate: string },
  catalog: Catalog,
  add: (f: Finding) => void,
): Topology {
  const { raw, replacedAt } = replaceHskon(dropIpFields(rawIn, add));
  const ids = new Set<string>();
  const types = new Map(catalog.deviceTypes.map((t) => [t.id, t]));

  /** Parst ein Element, meldet Ungültiges und Doppelte und reserviert die ID. */
  const take = <T extends { id: string }>(
    list: unknown,
    schema: z.ZodType<T>,
    kind: keyof typeof KINDS,
    path: string,
    accept: (el: T, index: number) => boolean,
  ): T[] => {
    const out: T[] = [];
    (list as unknown[]).forEach((item, i) => {
      const where = `${KINDS[kind]} ${String(i + 1)}`;
      const p = schema.safeParse(item);
      if (!p.success) {
        const field = safe(p.error.issues[0]?.path.join(".") ?? "");
        add({
          severity: "Fehler",
          code: "ungueltig",
          message: `${where} ist ungültig${field ? ` (Feld „${field}“)` : ""} und wurde nicht übernommen.`,
        });
        return;
      }
      const el = p.data;
      if (ids.has(el.id)) {
        add({
          severity: "Fehler",
          code: "doppelteId",
          message: `${where}: Die ID „${el.id}“ ist doppelt, der Eintrag wurde nicht übernommen.`,
        });
        return;
      }
      if (!accept(el, i)) return;
      dropped(item, el, `${path}[${String(i)}]`, add);
      ids.add(el.id);
      out.push(el);
    });
    return out;
  };

  const nodes = take<NodeT>(
    raw.nodes,
    Node,
    "Node",
    "topology.nodes",
    (n, i) => {
      const device = types.get(n.type);
      if (!device?.placeable) {
        add({
          severity: "Fehler",
          code: "unbekannterTyp",
          message: `Gerät „${n.id}“ hat den unbekannten Typ „${n.type}“ und wurde nicht übernommen.`,
        });
        return false;
      }
      if (replacedAt.has(i))
        add({
          severity: "Hinweis",
          code: "typErsetzt",
          message: `Gerät „${n.id}“ war ein Highspeed-Konnektor und ist jetzt ein TI-Gateway.`,
          ref: n.id,
        });
      return true;
    },
  ).map((n) => checkConfig(n, types, add));
  const nodeById = new Map(nodes.map((n) => [n.id, n]));

  // Belegung je Anschluss: Schema-Prüfung nach Regelwerk 2.2 (`multi`), keine Regel-ID
  const load = new Map<string, number>();
  const edges = take<EdgeT>(raw.edges, Edge, "Edge", "topology.edges", (e) => {
    const refuse = (code: Finding["code"], why: string) => {
      add({
        severity: "Fehler",
        code,
        message: `Verbindung „${e.id}“ wurde nicht übernommen: ${why}`,
      });
      return false;
    };
    const keys: string[] = [];
    // Diese Dienste sind nur über das Internet erreichbar (Issue #278); sonst würde der Anschluss unten als Fehler abgelehnt.
    const ohneTi = e.ends.find(
      (x) =>
        x.port === "ti" &&
        ["idpsek", "popp", "tim"].includes(nodeById.get(x.node)?.type ?? ""),
    );
    if (ohneTi) {
      add({
        severity: "Hinweis",
        code: "verbindungEntfallen",
        message: `Verbindung „${e.id}“ entfällt: Gerät „${ohneTi.node}“ hat keinen TI-Zugang mehr.`,
        ref: e.id,
      });
      return false;
    }
    for (const [j, end] of e.ends.entries()) {
      const node = nodeById.get(end.node);
      if (!node)
        return refuse("verweis", `Gerät „${end.node}“ fehlt in der Datei.`);
      const port = types.get(node.type)?.ports.find((p) => p.id === end.port);
      if (!port)
        return refuse(
          "anschluss",
          `Anschluss „${end.port}“ gibt es bei Gerät „${end.node}“ nicht.`,
        );
      const key = `${end.node}/${end.port}`;
      // zweites Ende am selben Anschluss zählt wie eine zweite Kante
      const taken = (load.get(key) ?? 0) + (j === 1 && keys[0] === key ? 1 : 0);
      if (!port.multi && taken >= 1)
        return refuse(
          "anschluss",
          `Anschluss „${end.port}“ von Gerät „${end.node}“ ist schon belegt.`,
        );
      keys.push(key);
    }
    for (const key of keys) load.set(key, (load.get(key) ?? 0) + 1);
    return true;
  });

  const zones = take<ZoneT>(
    raw.zones,
    Zone,
    "Zone",
    "topology.zones",
    () => true,
  );

  const scenarios = take<ScenarioT>(
    raw.scenarios ?? [],
    Scenario,
    "Scenario",
    "topology.scenarios",
    () => true,
  );

  return {
    ...meta,
    nodes: checkCards(nodes, catalog, add),
    edges,
    zones,
    ...(scenarios.length > 0 && { scenarios }),
  };
}

/** `config` nur bei Gerätetypen mit `netConfig:<variante>`, nur Felder der Variante. */
function checkConfig(
  node: NodeT,
  types: Map<string, Catalog["deviceTypes"][number]>,
  add: (f: Finding) => void,
): NodeT {
  const { config, ...rest } = node;
  if (config === undefined) return node;
  const name = configVariantOf(types.get(node.type)?.capabilities ?? []);
  const variant = name && configVariants[name];
  const parsed = variant?.safeParse(config);
  if (!parsed?.success) {
    add({
      severity: "Warnung",
      code: "konfiguration",
      message: `Gerät „${node.id}“ hat keine Netzwerkeinstellungen oder sie sind ungültig, sie wurden nicht übernommen.`,
      ref: node.id,
    });
    return rest;
  }
  dropped(config, parsed.data, `Gerät ${node.id}.config`, add);
  return { ...rest, config: parsed.data };
}

const omitCards = (n: NodeT): NodeT => {
  const copy = { ...n };
  delete copy.cards;
  return copy;
};

/** Karten über die Kartenregeln der Engine stecken (K-1, K-2, K-6, K-8, K-9). */
function checkCards(
  nodes: NodeT[],
  catalog: Catalog,
  add: (f: Finding) => void,
): NodeT[] {
  let t: Topology = {
    name: "",
    description: "",
    simDate: "2000-01-01",
    nodes: nodes.map((n) => omitCards(n)),
    edges: [],
    zones: [],
  };
  for (const node of nodes)
    for (const card of node.cards ?? []) {
      const r = plugCard(t, node.id, card, catalog);
      if (!r.ok) {
        add({
          severity: "Fehler",
          code: "karte",
          message: `Karte (${card.kind}) bei Gerät „${node.id}“ wurde nicht übernommen: ${r.message}`,
          ref: node.id,
        });
        continue;
      }
      t = r.topology;
      const plugged = r.topology.nodes
        .find((n) => n.id === node.id)
        ?.cards?.at(-1);
      if (
        card.kind === "egk" &&
        card.pinActive &&
        !(plugged as typeof card | undefined)?.pinActive
      )
        add({
          severity: "Hinweis",
          code: "karte",
          message: `Karte (${card.kind}) bei Gerät „${node.id}“ wurde angepasst (PIN-Einwilligung gibt es per NFC nicht).`,
          ref: node.id,
        });
    }
  return t.nodes;
}

/** Bei abweichender Katalogversion: jede Kante gegen die Verbindungsregeln, Verstöße bleiben als Warnung stehen. */
export function checkRules(
  topology: Topology,
  catalog: Catalog,
  add: (f: Finding) => void,
): void {
  let built: Topology = { ...topology, edges: [] };
  for (const e of topology.edges) {
    const [a, b] = e.ends;
    const r = validateConnection(
      built,
      a.node,
      a.port,
      b.node,
      b.port,
      catalog,
    );
    if (!r.ok)
      add({
        severity: "Warnung",
        code: "regel",
        message: `Verbindung „${e.id}“ verstößt gegen den aktuellen Katalog: ${safe(r.reason ?? "nicht erlaubt", 300)}`,
        ref: e.id,
      });
    built = { ...built, edges: [...built.edges, e] };
  }
}

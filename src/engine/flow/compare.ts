import type { Catalog, Example, Expr, Node, Topology } from "../../schema";
import { availableActions, type ActionState } from "./actions";
import { exampleTypes, withGateway } from "./examples";
import { deviceOf, matches } from "../network/devices";

type Action = Catalog["actions"][number];

export interface Comparison {
  /** Beispielaufbau passend zum Zugang des eigenen Aufbaus. */
  example: Example;
  /** Gerät, an dem die Aktion startet oder am ehesten starten könnte. */
  trigger?: Node;
  state?: ActionState;
  /** Alle Geräte, die die Aktion anbieten, in Reihenfolge des Plans (#671). */
  offers: { node: Node; state: ActionState }[];
  /** Grund, warum eine Voraussetzung nicht erfüllt ist. */
  reasonFor: (e: Expr) => string | undefined;
  /** Gerätetypen und Verbindungen (Index) des Beispiels, die im eigenen Aufbau fehlen. */
  missingTypes: Set<string>;
  missingConnections: Set<number>;
}

const EGK: Expr = { card: "egk", reader: true };
const READERS = ["kt", "leser"];
const SOFTWARE = ["pvs", "kis", "avs", "pflege", "ris", "lis"];

/** Vergleicht den eigenen Aufbau mit dem, was eine Aktion braucht (#504). */
export function compareAction(
  action: Action,
  base: Example,
  topology: Topology,
  catalog: Catalog,
): Comparison {
  const has = (type: string) => topology.nodes.some((n) => n.type === type);
  const example = has("gateway") && !has("kon") ? withGateway(base) : base;

  // Einzelne Bedingungen prüft dieselbe Engine: als Aktion, die nur diese verlangt
  const evaluate = (node: Node, requires: Expr, flows = catalog.flows) =>
    availableActions(node, topology, {
      ...catalog,
      flows,
      actions: [{ ...action, requires }],
      institutions: { ...catalog.institutions, limits: [] },
    })[0];
  const parts = "all" in action.requires ? action.requires.all : [];
  const own = { ...catalog, actions: [action] };
  const offers = topology.nodes.flatMap((node) => {
    const [state] = availableActions(node, topology, own);
    return state ? [{ node, state }] : [];
  });
  const [best] = offers
    .map(({ node, state }) => ({
      node,
      state,
      open: state.enabled
        ? -1
        : parts.filter((e) => !evaluate(node, e)?.enabled).length,
    }))
    .sort((a, b) => a.open - b.open);

  // „Gerät vorhanden“ prüft den ganzen Ablauf mit (#500). Das zählt erst, wenn alles andere erfüllt ist,
  // sonst träfe der Grund eines anderen Geräts diese Zeile.
  const isPresent = (e: Expr) => JSON.stringify(e).includes('"present"');
  const othersFit =
    best !== undefined &&
    parts.every((e) => isPresent(e) || evaluate(best.node, e)?.enabled);
  const reasonFor = (e: Expr) => {
    if (!best || best.state.enabled) return undefined;
    const s = evaluate(best.node, e, othersFit ? undefined : []);
    return s?.enabled ? undefined : s?.disabledReason;
  };
  const result = {
    example,
    ...(best && { trigger: best.node, state: best.state }),
    reasonFor,
    offers,
  };
  if (best?.state.enabled)
    return {
      ...result,
      missingTypes: new Set(),
      missingConnections: new Set(),
    };

  const category = (type: string) => deviceOf(type, catalog)?.category;
  /** Geräte im eigenen Aufbau, die dieselbe Aufgabe haben wie der Typ im Beispiel. */
  const alike = (type: string) =>
    topology.nodes.filter((n) => {
      if (n.type === type) return true;
      if (SOFTWARE.includes(type))
        return matches(action.offeredBy, type, catalog)
          ? matches(action.offeredBy, n.type, catalog)
          : SOFTWARE.includes(n.type);
      if (READERS.includes(type)) return READERS.includes(n.type);
      const c = category(type);
      return (c === "computer" || c === "lan") && category(n.type) === c;
    });
  const neighbours = (id: string) =>
    topology.edges.flatMap(({ ends: [a, b] }) =>
      a.node === id ? [b.node] : b.node === id ? [a.node] : [],
    );
  // Netzgeräte dazwischen zählen als Weg: ob ein Switch mehr oder weniger, ist gleich
  const passes = (id: string) => {
    const n = topology.nodes.find((x) => x.id === id);
    return (
      n !== undefined &&
      (category(n.type) === "lan" || ["internet", "cloud"].includes(n.type))
    );
  };
  const linked = (from: Node[], to: Node[]) => {
    const goal = new Set(to.map((n) => n.id));
    const seen = new Set(from.map((n) => n.id));
    for (const id of seen)
      for (const o of neighbours(id)) {
        if (goal.has(o)) return true;
        if (passes(o)) seen.add(o);
      }
    return false;
  };
  const isLan = (type: string) => category(type) === "lan";
  const exact = (type: string) => topology.nodes.filter((n) => n.type === type);
  const start = best ? [best.node] : [];
  const zugang = [...exact("kon"), ...exact("gateway")];
  // Karten stecken im eigenen Aufbau vielleicht woanders, etwa als HSM-B im TI-Gateway
  const cardsFit =
    best !== undefined &&
    parts.every((e) =>
      "need" in e && e.need === "poppToken"
        ? evaluate(best.node, EGK)?.enabled
        : !JSON.stringify(e).includes('"card"') || !reasonFor(e),
    );
  const spare = (type: string) => cardsFit && READERS.includes(type);

  const connected = ([a, b]: Example["connections"][number]) => {
    if (spare(a) || spare(b)) return true;
    if (isLan(a) && isLan(b)) {
      const [, next] =
        example.connections.find(([x, y]) => x === b && !isLan(y)) ?? [];
      return (
        linked(exact(a), exact(b)) ||
        (next !== undefined && linked(start, exact(next)))
      );
    }
    if (linked(alike(a), alike(b))) return true;
    // Ohne Switch oder Router, etwa am Smartphone, genügt der Weg zum Zugang
    const [lan, other] = isLan(a) ? [a, b] : [b, a];
    if (!isLan(lan) || alike(lan).length > 0) return false;
    const from = ["kon", "gateway"].includes(other) ? start : alike(other);
    return linked(from, zugang);
  };
  const missing = example.connections.flatMap((x, i) =>
    connected(x) ? [] : [i],
  );
  return {
    ...result,
    missingTypes: new Set(
      exampleTypes(example).filter((t) =>
        isLan(t)
          ? exact(t).length === 0 &&
            missing.some((i) => example.connections[i]?.includes(t))
          : !spare(t) && alike(t).length === 0,
      ),
    ),
    missingConnections: new Set(missing),
  };
}

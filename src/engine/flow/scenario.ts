import type { Catalog, Chapter, Topology } from "../../schema";
import { availableActions } from "./actions";
import {
  centreOf,
  facilitiesOf,
  hasHelipad,
  houseAt,
  houseName,
  housesOf,
} from "../plan/houses";
import { centerOf, holds } from "../plan/zones";

const KIND: Record<Exclude<Chapter["kind"], "aktion">, string> = {
  rettungswagen: "Ankunft mit dem Rettungswagen",
  hubschrauber: "Ankunft mit dem Hubschrauber",
  zufuss: "Ankunft zu Fuß",
  heimweg: "Weg nach Hause",
  stationaer: "Stationäre Aufnahme",
};

export const chapterTitle = (c: Chapter, catalog: Pick<Catalog, "actions">) =>
  c.kind === "aktion"
    ? (catalog.actions.find((a) => a.id === c.action)?.name ??
      "Unbekannte Aktion")
    : KIND[c.kind];

/** Grund, warum kein Hubschrauber landen kann (S-6), sonst `undefined`. */
export function noLanding(
  t: Pick<Topology, "nodes" | "zones">,
  catalog: Pick<Catalog, "deviceTypes" | "institutions">,
  size: { width: number; height: number },
): string | undefined {
  const houses = housesOf(t.zones);
  const facilities = facilitiesOf(houses, t, catalog, size);
  return houses.some((h) => hasHelipad(h, facilities.get(h.id)))
    ? undefined
    : "Der Hubschrauber braucht eine große Klinik mit mindestens drei Stockwerken ab dem Erdgeschoss, auf ihrem Dach liegt der Landeplatz.";
}

export const NO_WARD =
  "Stationär aufnehmen braucht ein Zimmer in einer Klinik.";

/** Zimmer, in die ein Patient aufgenommen werden kann (S-8). */
export function wards(
  t: Pick<Topology, "nodes" | "zones">,
  catalog: Pick<Catalog, "deviceTypes" | "institutions">,
  size: { width: number; height: number },
) {
  const houses = housesOf(t.zones);
  const facilities = facilitiesOf(houses, t, catalog, size);
  return t.zones.filter((z) => {
    const middle = z.kind === "raum" && centreOf(z.id, t, size);
    const house = middle && houseAt(houses, middle);
    return !!house && facilities.get(house.id) === "klinik";
  });
}

/** Ort eines Kapitels: Raum und Gerät, dazu das Ziel, oder das Zimmer der Aufnahme, sonst leer. */
export function chapterPlace(
  { node, target, room: ward }: Chapter,
  t: Pick<Topology, "nodes" | "zones">,
  nameOf: (id: string) => string,
  size: { width: number; height: number },
): string {
  if (ward) {
    const zone = t.zones.find((z) => z.id === ward);
    return zone ? (zone.label ?? "Zimmer") : "Zimmer fehlt";
  }
  if (!node) return "";
  const at = t.nodes.find((n) => n.id === node);
  if (!at) return "Gerät fehlt";
  const middle = centerOf(at, size);
  const room = t.zones.find(
    (z) => z.kind === "raum" && holds(z.area, middle),
  )?.label;
  const from = [room, nameOf(node)].filter(Boolean).join(", ");
  if (!target) return from;
  return t.nodes.some((n) => n.id === target)
    ? `${from}, an ${houseName(target, t, size) ?? nameOf(target)}`
    : `${from}, Ziel fehlt`;
}

/**
 * Prüft vor einem Kapitel, ob seine Aktion möglich ist (S-3), mit denselben
 * Regeln wie die Karte „Auswahl“. Passen mehrere Terminals, gilt das erste.
 */
export function chapterReady(
  chapter: Chapter,
  topology: Topology,
  catalog: Parameters<typeof availableActions>[2],
):
  | { ok: true; terminal?: string; target?: string }
  | { ok: false; reason: string } {
  const node = topology.nodes.find((n) => n.id === chapter.node);
  if (!node) return { ok: false, reason: "Das Gerät dieses Kapitels fehlt." };
  const state = availableActions(node, topology, catalog).find(
    (a) => a.id === chapter.action,
  );
  if (!state)
    return { ok: false, reason: "Dieses Gerät bietet die Aktion nicht an." };
  const { target } = chapter;
  if (target && !state.targets?.includes(target))
    return { ok: false, reason: "Das Ziel dieses Kapitels fehlt." };
  if (!state.enabled)
    return {
      ok: false,
      reason: state.disabledReason ?? "Die Aktion ist nicht möglich.",
    };
  const terminal = state.terminal ?? state.chooseTerminal?.[0];
  return {
    ok: true,
    ...(terminal && { terminal }),
    ...(target && { target }),
  };
}

/** Ein Ablauf, den die Ansicht anbietet (H-3). */
export interface Showcase {
  node: string;
  action: string;
  name: string;
  category: string;
  /** Läuft in einen Ausfall (#652). */
  outage?: boolean;
  /** Passen mehrere Terminals, gilt wie in S-3 das erste. */
  terminal?: string;
}

/** Alle jetzt möglichen Abläufe in der Reihenfolge des Katalogs, je Aktion einmal am ersten passenden Gerät. */
export function showcases(
  topology: Topology,
  catalog: Parameters<typeof availableActions>[2],
): Showcase[] {
  const found = new Map<string, Showcase>();
  for (const node of topology.nodes)
    for (const a of availableActions(node, topology, catalog)) {
      // Ein Gerät, an dem der Ablauf durchläuft, geht vor (#652)
      const first = found.get(a.id);
      if (!a.enabled || (first && (!first.outage || a.outage))) continue;
      const terminal = a.terminal ?? a.chooseTerminal?.[0];
      found.set(a.id, {
        node: node.id,
        action: a.id,
        name: a.name,
        category: a.category,
        ...(terminal && { terminal }),
        ...(a.outage && { outage: true }),
      });
    }
  return catalog.actions.flatMap(({ id }) => found.get(id) ?? []);
}

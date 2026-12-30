import type { Catalog, Chapter, Topology } from "../schema";
import { availableActions } from "./actions";
import { facilitiesOf, hasHelipad, housesOf } from "./houses";
import { holds } from "./zones";

const KIND: Record<Exclude<Chapter["kind"], "aktion">, string> = {
  rettungswagen: "Ankunft mit dem Rettungswagen",
  hubschrauber: "Ankunft mit dem Hubschrauber",
  zufuss: "Ankunft zu Fuß",
  heimweg: "Weg nach Hause",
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

/** Ort eines Kapitels: Raum und Gerät, leer ohne Gerät. */
export function chapterPlace(
  { node }: Chapter,
  t: Pick<Topology, "nodes" | "zones">,
  nameOf: (id: string) => string,
  size: { width: number; height: number },
): string {
  if (!node) return "";
  const at = t.nodes.find((n) => n.id === node)?.position;
  if (!at) return "Gerät fehlt";
  const middle = { x: at.x + size.width / 2, y: at.y + size.height / 2 };
  const room = t.zones.find(
    (z) => z.kind === "raum" && holds(z.area, middle),
  )?.label;
  return [room, nameOf(node)].filter(Boolean).join(", ");
}

/**
 * Prüft vor einem Kapitel, ob seine Aktion möglich ist (S-3), mit denselben
 * Regeln wie das Kontextmenü. Passen mehrere Terminals, gilt das erste.
 */
export function chapterReady(
  chapter: Chapter,
  topology: Topology,
  catalog: Parameters<typeof availableActions>[2],
): { ok: true; terminal?: string } | { ok: false; reason: string } {
  const node = topology.nodes.find((n) => n.id === chapter.node);
  if (!node) return { ok: false, reason: "Das Gerät dieses Kapitels fehlt." };
  const state = availableActions(node, topology, catalog).find(
    (a) => a.id === chapter.action,
  );
  if (!state)
    return { ok: false, reason: "Dieses Gerät bietet die Aktion nicht an." };
  if (!state.enabled)
    return {
      ok: false,
      reason: state.disabledReason ?? "Die Aktion ist nicht möglich.",
    };
  const terminal = state.terminal ?? state.chooseTerminal?.[0];
  return { ok: true, ...(terminal && { terminal }) };
}

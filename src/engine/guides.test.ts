import { describe, expect, it } from "vitest";
import {
  catalogSchema,
  checkReferences,
  loadCatalog,
  type AnyCard,
  type Topology,
} from "../schema";
import { availableActions, issueToken } from "./actions";
import { plugCard, unplugCard } from "./cards";
import { taskDone, type GuideCtx, type GuideTask } from "./guideChecks";
import { bindFlow } from "./simulation";

const catalog = loadCatalog();
type Mode = GuideCtx["mode"];

const topologyOf = (preset: string): Topology => {
  const t = catalog.presets.find((p) => p.id === preset)?.topology;
  if (!t) throw new Error(`Preset ${preset} fehlt`);
  return t;
};
const patch = (t: Topology, id: string, change: object): Topology => ({
  ...t,
  nodes: t.nodes.map((n) => (n.id === id ? { ...n, ...change } : n)),
});
const swap = (t: Topology, node: string, card: AnyCard): Topology => {
  const r = plugCard(unplugCard(t, node, card.kind), node, card, catalog);
  if (!r.ok) throw new Error(r.message);
  return r.topology;
};

const ausfall = (id: string) => (t: Topology) => patch(t, id, { fault: true });
const ziehe =
  (node: string, kind: AnyCard["kind"]) =>
  (t: Topology): Topology =>
    unplugCard(t, node, kind);

/** Handgriffe zu den Fehlern, in der Reihenfolge der Karte. */
const FAULTS: Record<string, ((t: Topology) => Topology)[]> = {
  praxis: [
    ziehe("kt1", "hba"),
    (t) =>
      swap(t, "kt1", { kind: "hba", expires: "2026-10-31", unlocked: true }),
  ],
  klinikum: [
    (t) => patch(t, "st_ap", { config: { vlan: "WLAN" } }),
    ausfall("gw1"),
  ],
  "hebamme-mobil": [
    (t) =>
      swap(t, "gateway-1", {
        kind: "hsmb",
        expires: "2029-11-23",
        software: "pvs-1",
        revoked: true,
      }),
  ],
  apotheke: [ausfall("vsdm1")],
  krankenhaus: [ausfall("kt1"), ausfall("gw1")],
  "praxis-parallel": [
    ausfall("vsdm-1"),
    (t) =>
      swap(t, "kt-1", {
        kind: "smcb",
        expires: "2029-11-01",
        unlocked: true,
        institution: "oid_institution-vorsorge-reha",
      }),
  ],
  "pflege-mobil": [ausfall("zeta-1")],
  "kim-hebamme-krankenhaus": [ziehe("kt-1", "smcb"), ausfall("kim-1")],
  "mvz-cloud": [ausfall("rt1"), ausfall("gw1")],
  pflegeheim: [ziehe("kt1", "smcb")],
  "reha-klinik": [ziehe("kt1", "hba"), ausfall("vsdm1")],
  uniklinik: [ausfall("gw1")],
  "apotheke-popp": [ausfall("zeta1")],
};

/** Spielt die Aktion am ersten Gerät, das sie ohne Problem ausführt. */
function play(t: Topology, id: string, mode: Mode): Topology {
  const action = catalog.actions.find((a) => a.id === id);
  const flow = catalog.flows.find((f) => f.id === action?.flow);
  if (!action || !flow) throw new Error(`Aktion ${id} fehlt`);
  for (const n of t.nodes) {
    const a = availableActions(n, t, catalog, mode).find((x) => x.id === id);
    if (!a?.enabled) continue;
    if (bindFlow(flow, n, t, catalog, a.terminal).some((s) => s.problem))
      continue;
    return action.issues
      ? issueToken(action.issues, n, t, catalog, a.terminal)
      : t;
  }
  throw new Error(`${id} läuft an keinem Gerät ohne Problem`);
}

describe("Begleitkarten (#363)", () => {
  it("[#364] jedes Preset hat eine Begleitkarte", () => {
    expect(catalog.guides.map((g) => g.preset).sort()).toEqual(
      catalog.presets.map((p) => p.id).sort(),
    );
  });

  it.each(catalog.guides.map((g) => [g.preset, g] as const))(
    "%s: beim Öffnen ist nichts erledigt, danach ist alles der Reihe nach lösbar",
    (preset, guide) => {
      for (const mode of ["simple", "advanced"] as const) {
        const tasks = [...guide.tasks, ...guide.faults];
        let topology = topologyOf(preset);
        const played: string[] = [];
        const done = (t: GuideTask) =>
          taskDone(t, { topology, catalog, mode, played });
        expect(tasks.filter(done)).toEqual([]);

        for (const t of guide.tasks) {
          if (!("played" in t.done)) throw new Error("Handgriff fehlt");
          topology = play(topology, t.done.played, mode);
          played.push(t.done.played);
          expect(done(t), t.text).toBe(true);
        }
        expect(FAULTS[preset]).toHaveLength(guide.faults.length);
        guide.faults.forEach((t, i) => {
          expect(done(t), `vorher: ${t.text}`).toBe(false);
          topology = FAULTS[preset]?.[i]?.(topology) ?? topology;
          expect(done(t), t.text).toBe(true);
        });
      }
    },
  );

  it("„behoben“ zählt eine Erweitert-Regel auch im Modus Einfach, solange sie anschlägt", () => {
    const topology = patch(topologyOf("praxis"), "pc1", {
      config: { ip: "999.1.1.1" },
    });
    const ctx = { topology, catalog, mode: "simple", played: [] } as const;
    expect(taskDone({ text: "x", done: { fixed: "P-8" } }, ctx)).toBe(false);
    expect(taskDone({ text: "x", done: { reported: "P-8" } }, ctx)).toBe(false);
  });

  it("ein gelöschtes Gerät gilt nicht als gesperrt", () => {
    const t = topologyOf("praxis");
    const topology = { ...t, nodes: t.nodes.filter((n) => n.id !== "pc1") };
    expect(
      taskDone(
        { text: "x", done: { locked: "erezept-ausstellen", node: "pc1" } },
        { topology, catalog, mode: "simple", played: [] },
      ),
    ).toBe(false);
  });

  it("meldet kaputte Verweise und verlangt einen Fehler je Karte", () => {
    const [first, ...rest] = catalog.guides;
    if (!first) throw new Error("keine Begleitkarte");
    const mit = (change: object) => ({
      ...catalog,
      guides: [{ ...first, ...change }, ...rest],
    });
    const kaputt = mit({
      devices: ["pc1", "weg"],
      tasks: [{ text: "x", done: { played: "a" } }],
      faults: [
        { text: "x", done: { locked: "b", node: "c" } },
        { text: "x", done: { reported: "P-0" } },
      ],
    });
    expect(checkReferences(catalogSchema.parse(kaputt))).toEqual([
      "Begleitkarte praxis: Gerät „weg“ fehlt",
      "Begleitkarte praxis: Aktion „a“ fehlt",
      "Begleitkarte praxis: Aktion „b“ fehlt",
      "Begleitkarte praxis: Gerät „c“ fehlt",
      "Begleitkarte praxis: Prüfregel „P-0“ fehlt",
    ]);
    expect(catalogSchema.safeParse(mit({ faults: [] })).success).toBe(false);
  });
});

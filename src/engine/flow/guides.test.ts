import { describe, expect, it } from "vitest";
import {
  catalogSchema,
  loadCatalog,
  type AnyCard,
  type Topology,
} from "../../schema";
import { checkReferences } from "../../schema/references";
import { availableActions } from "./actions";
import { issueToken } from "./tokens";
import { plugCard, unplugCard } from "../network/cards";
import { taskDone, type GuideTask } from "./guideChecks";
import { bindFlow } from "./bindFlow";

const catalog = loadCatalog();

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
  "praxis-tiaas": [
    (t) => ({
      ...t,
      nodes: t.nodes.filter((n) => n.id !== "fw1"),
      edges: t.edges
        .filter((e) => !e.ends.some((x) => x.node === "fw1"))
        .concat({
          id: "e-sw1-rt1",
          fault: false,
          ends: [
            { node: "sw1", port: "p4" },
            { node: "rt1", port: "lan1" },
          ],
        }),
    }),
  ],
  praxis: [
    ziehe("kt1", "hba"),
    (t) =>
      swap(t, "kt1", { kind: "hba", expires: "2026-10-31", unlocked: true }),
  ],
  klinikum: [
    (t) => patch(t, "st_ap", { config: { vlan: "WLAN" } }),
    ausfall("gw1"),
  ],
  apotheke: [ausfall("vsdm1")],
  krankenhaus: [ausfall("kt1"), ausfall("gw1")],
  "krankenhaus-cloud": [ausfall("kt1"), ausfall("gw1")],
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
  "apotheke-popp": [ausfall("zeta1")],
  "zwei-kliniken": [ausfall("a_gw1")],
  "onkologie-apotheke": [ausfall("kim1")],
};

/** Umbauten der Begleitkarten, nach der Nummer der Aufgabe (#648). */
const UMBAU: Record<string, Record<number, (t: Topology) => Topology>> = {
  "praxis-tiaas": {
    1: (t) => ({
      ...t,
      nodes: t.nodes.filter((n) => n.id !== "kon1"),
      edges: t.edges.filter((e) => !e.ends.some((x) => x.node === "kon1")),
    }),
    2: (t) => ({
      ...t,
      nodes: [
        ...t.nodes,
        {
          id: "gw1",
          type: "gateway",
          fault: false,
          position: { x: 900, y: 170 },
        },
      ],
      edges: [
        ...t.edges,
        {
          id: "e-rt1-gw1",
          fault: false,
          ends: [
            { node: "rt1", port: "lan2" },
            { node: "gw1", port: "lan" },
          ],
        },
        {
          id: "e-gw1-zentral1",
          fault: false,
          ends: [
            { node: "gw1", port: "ti" },
            { node: "zentral1", port: "netz" },
          ],
        },
      ],
    }),
    3: (t) =>
      ["kt1", "kt2"].reduce((acc, id) => {
        const kt = acc.nodes.find((n) => n.id === id);
        return patch(acc, id, {
          config: { ...kt?.config, pairedWith: "gw1" },
        });
      }, t),
  },
};

/** Spielt die Aktion am ersten Gerät, das sie ohne Problem ausführt. */
function play(t: Topology, id: string): Topology {
  const action = catalog.actions.find((a) => a.id === id);
  const flow = catalog.flows.find((f) => f.id === action?.flow);
  if (!action || !flow) throw new Error(`Aktion ${id} fehlt`);
  for (const n of t.nodes) {
    const a = availableActions(n, t, catalog).find((x) => x.id === id);
    if (!a?.enabled) continue;
    if (bindFlow(flow, n, t, catalog, a.terminal).some((s) => s.problem))
      continue;
    return action.issues
      ? issueToken(action.issues, n, t, catalog, a.terminal, a.targets?.[0])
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
      const tasks = [...guide.tasks, ...guide.faults];
      let topology = topologyOf(preset);
      const played: string[] = [];
      const done = (t: GuideTask) => taskDone(t, { topology, catalog, played });
      expect(tasks.filter(done)).toEqual([]);

      for (const t of guide.tasks) {
        if ("played" in t.done) {
          topology = play(topology, t.done.played);
          const { played: id, via } = t.done;
          played.push(id, ...(via ? [`${id}@${via}`] : []));
        } else {
          expect(done(t), `vorher: ${t.text}`).toBe(false);
          topology =
            UMBAU[preset]?.[guide.tasks.indexOf(t)]?.(topology) ?? topology;
        }
        expect(done(t), t.text).toBe(true);
      }
      expect(FAULTS[preset]).toHaveLength(guide.faults.length);
      guide.faults.forEach((t, i) => {
        expect(done(t), `vorher: ${t.text}`).toBe(false);
        topology = FAULTS[preset]?.[i]?.(topology) ?? topology;
        expect(done(t), t.text).toBe(true);
      });
    },
  );

  it("„behoben“ zählt erst, wenn die Regel nicht mehr anschlägt", () => {
    const topology = patch(topologyOf("praxis"), "kon1", {
      config: { updateOk: false },
    });
    const ctx = { topology, catalog, played: [] } as const;
    expect(taskDone({ text: "x", done: { fixed: "P-16" } }, ctx)).toBe(false);
    expect(taskDone({ text: "x", done: { reported: "P-16" } }, ctx)).toBe(true);
  });

  it("ein gelöschtes Gerät gilt nicht als gesperrt", () => {
    const t = topologyOf("praxis");
    const topology = { ...t, nodes: t.nodes.filter((n) => n.id !== "pc1") };
    expect(
      taskDone(
        { text: "x", done: { locked: "erezept-ausstellen", node: "pc1" } },
        { topology, catalog, played: [] },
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

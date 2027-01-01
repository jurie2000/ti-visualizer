import { describe, expect, it } from "vitest";
import { loadCatalog, type Node, type Topology } from "../../schema";
import { houseName } from "../plan/houses";
import { NODE_SIZE } from "../plan/sizes";
import { availableActions } from "./actions";
import { bindFlow } from "./bindFlow";
import { chapterPlace, chapterReady } from "./scenario";
import { issueToken, partnerOf } from "./tokens";
import campus from "./fixtures/klinik-campus.json";

// Austausch zwischen Einrichtungen (Issues #631 bis #639)
const catalog = loadCatalog();
const preset = (id: string) => {
  const t = catalog.presets.find((p) => p.id === id)?.topology;
  if (!t) throw new Error(`Preset ${id} fehlt`);
  return t;
};
const action = (id: string) =>
  catalog.actions.find((a) => a.id === id) as (typeof catalog.actions)[number];
const nodeOf = (t: Topology, id: string) =>
  t.nodes.find((n) => n.id === id) as Node;
const state = (t: Topology, trigger: string, id: string) =>
  availableActions(nodeOf(t, trigger), t, catalog).find((a) => a.id === id);

/** Spielt eine Aktion wie der Player; scheitert sie, schlägt der Test fehl. */
function play(t: Topology, trigger: string, id: string, target?: string) {
  const s = state(t, trigger, id);
  expect(s, `${id} an ${trigger}`).toMatchObject({ enabled: true });
  const a = action(id);
  const flow = catalog.flows.find(
    (f) => f.id === ((target && a.target?.flow) || a.flow),
  );
  if (!flow) throw new Error(`Ablauf ${a.flow} fehlt`);
  const terminal = s?.terminal ?? s?.chooseTerminal?.[0];
  const node = nodeOf(t, trigger);
  const steps = bindFlow(flow, node, t, catalog, terminal, target);
  expect(
    steps.filter((x) => x.problem),
    `${id} an ${trigger}`,
  ).toEqual([]);
  const partner = partnerOf(a.issues, node, t, catalog, target);
  const topology = a.issues
    ? issueToken(a.issues, node, t, catalog, terminal, target)
    : t;
  return { t: topology, steps, partner };
}

describe("KIM-Nachricht mit Ziel (#639)", () => {
  const start = preset("zwei-kliniken");

  it("nur das Ziel holt ab, danach ist die Nachricht weg", () => {
    expect(state(start, "pc1", "kim-senden")?.targets).toEqual(["a_kis1"]);
    const sent = play(start, "pc1", "kim-senden", "a_kis1");
    expect(sent.partner).toEqual({ word: "an", id: "a_kis1" });
    expect(sent.t.tokens?.mails).toEqual([{ from: "kis1", to: "a_kis1" }]);
    expect(state(sent.t, "pc2", "kim-abholen")?.enabled).toBe(false);
    const got = play(sent.t, "a_pc1", "kim-abholen");
    expect(got.partner).toEqual({ word: "von", id: "kis1" });
    expect(got.t.tokens?.mails).toEqual([]);
    expect(state(got.t, "a_pc1", "kim-abholen")?.enabled).toBe(false);
  });

  it("ein drittes System sieht eine fremde Nachricht nicht", () => {
    const t = {
      ...start,
      tokens: { mails: [{ from: "a_kis1", to: "gibt-es-nicht" }] },
    };
    expect(state(t, "pc1", "kim-abholen")?.enabled).toBe(false);
  });

  it("der eArztbrief lässt sich abholen, auch ohne Ziel", () => {
    const mit = play(start, "pc1", "earztbrief-kim", "a_kis1").t;
    expect(state(mit, "a_pc1", "kim-abholen")?.enabled).toBe(true);
    const ohne = play(start, "pc1", "earztbrief-kim").t;
    expect(ohne.tokens).toEqual({ kim: ["kis1"] });
    expect(play(ohne, "a_pc1", "kim-abholen").t.tokens?.kim).toEqual([]);
  });

  it("eine gerichtete Nachricht kommt vor einer ohne Ziel", () => {
    const t = play(
      play(start, "pc1", "kim-senden").t,
      "pc1",
      "kim-senden",
      "a_kis1",
    ).t;
    const erste = play(t, "a_pc1", "kim-abholen").t;
    expect(erste.tokens).toMatchObject({ kim: ["kis1"], mails: [] });
  });
});

describe("TI-Messenger mit Ziel (#633)", () => {
  it("stellt an den TI-Messenger im anderen Haus zu, ohne Ziel endet der Weg außerhalb", () => {
    const t = preset("zwei-kliniken");
    const mit = play(t, "timc1", "tim-senden", "a_timc1");
    expect(mit.steps.map((s) => [s.nodes[0], s.nodes.at(-1)])).toEqual([
      ["timc1", "tim1"],
      ["tim1", "tim1"],
      ["tim1", "a_timc1"],
    ]);
    const ohne = play(t, "timc1", "tim-senden");
    expect(ohne.steps.at(-1)?.nodes).toEqual([]);
    expect(ohne.partner).toBeUndefined();
  });
});

describe("Gemeinsamer Blick in die ePA (#634)", () => {
  it("nennt das Haus, das zuletzt ein Dokument hochgeladen hat", () => {
    const t = preset("zwei-kliniken");
    expect(play(t, "a_pc1", "epa-dokumente-einsehen").partner).toBeUndefined();
    const nachA = play(t, "pc1", "befund-epa-hochladen").t;
    const sicht = play(nachA, "a_pc1", "epa-dokumente-einsehen");
    expect(sicht.partner).toEqual({ word: "von", id: "kis1" });
    expect(houseName("kis1", t, NODE_SIZE)).toBe("Kreiskrankenhaus Nord");
    expect(sicht.t.tokens).toEqual(nachA.tokens);
  });

  it("ein Befund aus der Radiologie trägt das Haus der Radiologie", () => {
    const t = campus as unknown as Topology;
    const { epa } = play(t, "rad_pc", "befund-epa-hochladen").t.tokens ?? {};
    expect(epa).toEqual(["rad_ris"]);
    expect(houseName("rad_ris", t, NODE_SIZE)).toBe("Diagnostikzentrum");
  });
});

describe("E-Rezept direkt zuweisen (#635)", () => {
  const start = preset("onkologie-apotheke");

  it("einlösen geht erst nach dem Abholen und nur einmal", () => {
    const einloesen = (t: Topology) =>
      state(t, "a_pc1", "erezept-zugewiesen-einloesen");
    const zugewiesen = play(start, "p_pc1", "erezept-zuweisen", "a_avs").t;
    expect(einloesen(zugewiesen)).toMatchObject({
      enabled: false,
      disabledReason: expect.stringContaining("KIM-Nachricht") as string,
    });
    const abgeholt = play(zugewiesen, "a_pc1", "kim-abholen").t;
    expect(state(abgeholt, "a_pc1", "kim-abholen")?.enabled).toBe(false);
    const fertig = play(abgeholt, "a_pc1", "erezept-zugewiesen-einloesen");
    expect(fertig.partner).toEqual({ word: "von", id: "p_pvs" });
    expect(einloesen(fertig.t)?.enabled).toBe(false);
  });

  it("ohne Ziel bleibt nichts im Plan liegen", () => {
    const t = play(start, "p_pc1", "erezept-zuweisen").t;
    expect(t.tokens).toBeUndefined();
  });
});

describe("Szenarien über Gebäudegrenzen (#632, #636 bis #638)", () => {
  it.each(
    catalog.presets.flatMap(({ id, topology }) =>
      (topology.scenarios ?? []).map((s) => [id, s.name, topology, s] as const),
    ),
  )("%s: %s läuft ohne Halt durch", (_id, _name, topology, scenario) => {
    let t: Topology = topology;
    for (const c of scenario.chapters) {
      if (c.kind !== "aktion") continue;
      expect(chapterReady(c, t, catalog), c.id).toMatchObject({ ok: true });
      t = play(t, c.node ?? "", c.action ?? "", c.target).t;
    }
  });

  it("hält an, wenn das Ziel fehlt, und nennt es in der Liste", () => {
    const t = preset("zwei-kliniken");
    const brief = t.scenarios?.[0]?.chapters.find((c) => c.id === "brief");
    if (!brief) throw new Error("Kapitel fehlt");
    const ort = (x: Topology) => chapterPlace(brief, x, (id) => id, NODE_SIZE);
    expect(ort(t)).toBe("Notaufnahme, pc1, an Klinikum St. Anna");
    const ohne = {
      ...t,
      nodes: t.nodes.filter((n) => n.id !== "a_kis1"),
      edges: t.edges.filter((e) => e.ends.every((x) => x.node !== "a_kis1")),
    };
    expect(ort(ohne)).toContain("Ziel fehlt");
    expect(chapterReady(brief, ohne, catalog)).toEqual({
      ok: false,
      reason: "Das Ziel dieses Kapitels fehlt.",
    });
  });
});

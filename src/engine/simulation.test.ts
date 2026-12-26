import { describe, expect, it } from "vitest";
import type { AnyCard, Node, Topology } from "../schema";
import { loadCatalog } from "../schema/loadCatalog";
import {
  IDLE,
  bindFlow,
  simStep,
  stepDelayMs,
  travelTimes,
  type Sim,
  type SimEvent,
} from "./simulation";

const catalog = loadCatalog();

// Alle Geräte, Knoten-ID = Typ-ID: Konnektor → Router → Internet → VPN → Zentrales Netz.
const card = (kind: "egk" | "hba" | "smcb"): AnyCard =>
  kind === "egk"
    ? { kind, expires: "2027-01-01", pinActive: true }
    : { kind, expires: "2027-01-01", unlocked: true };
const TYPES = [
  ...["pvs", "avs", "kimcm", "kt", "kon", "mkt", "cardlink", "timc"],
  ...["erpapp", "epaapp", "switch", "router", "internet", "vpn", "zentral"],
  ...["vsdm", "erp", "idp", "idpsek", "kim", "epa", "tim", "vzd", "kk"],
  ...["popp", "zeta", "vsdm2"],
];
const LINKS: [string, string][] = [
  ...["pvs", "avs", "kimcm", "kt", "kon"].map((n): [string, string] => [
    "switch",
    n,
  ]),
  ["mkt", "pvs"],
  ["kim", "kk"],
  ["cardlink", "kon"],
  ["kon", "router"],
  ["router", "internet"],
  ["internet", "vpn"],
  ["vpn", "zentral"],
  ["timc", "internet"],
  ["erpapp", "internet"],
  ["epaapp", "internet"],
  ["internet", "tim"],
  ["internet", "erp"],
  ["internet", "idp"],
  ["internet", "idpsek"],
  ["internet", "popp"],
  ["internet", "zeta"],
  ["zeta", "vsdm2"],
  ["internet", "epa"],
  ...["vsdm", "erp", "idp", "kim", "epa", "vzd", "kk"].map(
    (s): [string, string] => ["zentral", s],
  ),
];
const build = (skip: string[] = []): Topology => ({
  name: "t",
  description: "",
  simDate: "2026-11-01",
  zones: [],
  nodes: TYPES.filter((id) => !skip.includes(id)).map((id) => ({
    id,
    type: id,
    position: { x: 0, y: 0 },
    fault: false,
    ...(id === "kt" ? { cards: [card("egk"), card("hba"), card("smcb")] } : {}),
  })),
  edges: LINKS.filter(([a, b]) => ![a, b].some((x) => skip.includes(x))).map(
    ([a, b]) => ({
      id: `${a}-${b}`,
      fault: false,
      ends: [
        { node: a, port: "p" },
        { node: b, port: "p" },
      ],
    }),
  ),
});

const bind = (flow: string, trigger: string, t = build()) =>
  bindFlow(
    catalog.flows.find((f) => f.id === flow) as never,
    t.nodes.find((n) => n.id === trigger) as Node,
    t,
    catalog,
  );

const TRIGGER: Record<string, string> = {
  tim: "timc",
  erezeptEinloesen: "avs",
  erezeptEinloesenCode: "avs",
  erezeptEinloesenPopp: "avs",
  erezeptQuittung: "avs",
  erezeptZurueckgeben: "avs",
  cardlinkErp: "avs",
  cardlinkVsdm: "cardlink",
  mobkt: "mkt",
  appErezept: "erpapp",
  appErezeptEgk: "erpapp",
  appEpa: "epaapp",
};
const ROLE: Record<string, string> = { K: "kon", T: "kt" };
// Regelwerk 6.0 kennt hier keinen Weg: Smartphone und Empfängerseite sind Rolle E und laufen außerhalb der Pfadregel.
const NO_PATH = new Set([
  "tim:1",
  "tim:2",
  "cardlinkErp:0",
  "cardlinkErp:1",
  "cardlinkVsdm:0",
  "cardlinkVsdm:1",
]);

describe("bindFlow (Regelwerk 7, FR-8)", () => {
  // `zetaHsmb` und `epaGateway` brauchen ein TI-Gateway mit HSM-B, hier gibt es nur den Konnektor: Tests in mobil.test.ts
  it.each(
    catalog.flows
      .map((f) => f.id)
      .filter((id) => !["zetaHsmb", "epaGateway"].includes(id)),
  )("Ablauf %s: Schrittfolge und Enden entsprechen dem Katalog", (id) => {
    const flow = catalog.flows.find((f) => f.id === id);
    const trigger = TRIGGER[id] ?? "pvs";
    const primary = trigger === "mkt" ? "pvs" : trigger;
    const bound = bind(id, trigger);
    expect(bound.map((s) => s.label)).toEqual(flow?.steps.map((s) => s.label));
    expect(bound.map((s) => s.tech)).toEqual(flow?.steps.map((s) => s.tech));
    const node = (r: string) => (r === "P" ? primary : (ROLE[r] ?? r));
    flow?.steps.forEach((s, i) => {
      const nodes = bound[i]?.nodes ?? [];
      if (NO_PATH.has(`${id}:${String(i)}`)) {
        expect(nodes).toEqual([]);
        return;
      }
      expect([nodes[0], nodes.at(-1)], `${id} Schritt ${String(i)}`).toEqual([
        node(s.from),
        node(s.to),
      ]);
    });
  });

  it("[#254] PoPP-Ablauftext am Arbeitsplatz mit Kartenterminal nennt den Zugang, nicht NFC", () => {
    const text = bind("popp", "pvs")[1]?.text;
    expect(text).toContain("Konnektor oder das TI-Gateway");
    expect(text).not.toContain("NFC");
  });

  it("mobkt: P ist das per USB verbundene Primärsystem, nicht das mobile KT", () => {
    expect(bind("mobkt", "mkt")[2]).toMatchObject({
      nodes: ["mkt", "pvs"],
      edges: ["mkt-pvs"],
    });
  });

  it("CardLink ohne E-Rezept-App: Schritte laufen ohne Problem", () => {
    const steps = bind("cardlinkVsdm", "cardlink", build(["erpapp"]));
    expect(steps.map((s) => s.problem)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(steps[2]?.nodes).toEqual(["cardlink", "kon"]);
  });

  it("tim: Empfängerseite liegt außerhalb der Topologie, ohne Problem", () => {
    const steps = bind("tim", "timc");
    expect(steps[1]).toEqual(expect.objectContaining({ nodes: [] }));
    expect(steps[2]?.problem).toBeUndefined();
    expect(steps[0]?.nodes).toEqual(["timc", "internet", "tim"]);
  });

  it("Ablauf appEpa: ePA-App erreicht das Aktensystem", () => {
    const steps = bind("appEpa", "epaapp", build(["erpapp"]));
    expect(steps.map((s) => s.nodes.at(-1))).toEqual(["epa", "idpsek", "epa"]);
  });

  it("P→E-Rezept-FD läuft über Zugang und VPN-Zugangsdienst (6.0)", () => {
    const step = bind("erezept", "pvs")[3];
    expect(step?.nodes).toContain("kon");
    expect(step?.nodes).toContain("vpn");
    expect(step?.edges).toHaveLength((step?.nodes.length ?? 0) - 1);
  });

  it.each(["notfalldaten", "notfalldatenSchreiben", "emp"])(
    "Ablauf %s läuft ohne VPN und Fachdienst",
    (id) => {
      const t = build(["vpn", "zentral", "vsdm", "erp", "idp", "epa", "kim"]);
      const steps = bind(id, "pvs", t);
      for (const st of steps) {
        expect(st.problem).toBeUndefined();
        expect(st.nodes.length).toBeGreaterThan(1);
      }
      const nodes = steps.flatMap((s) => s.nodes);
      expect(nodes.length).toBeGreaterThan(0);
      for (const n of nodes)
        expect(["pvs", "switch", "kon", "kt"]).toContain(n);
    },
  );

  it("mehrere Terminals ohne Wahl: T bleibt ungebunden, mit Wahl gebunden", () => {
    const t = build();
    const two: Topology = {
      ...t,
      nodes: [
        ...t.nodes,
        { ...(t.nodes.find((n) => n.id === "kt") as Node), id: "kt2" },
      ],
      edges: [
        ...t.edges,
        {
          id: "sw-kt2",
          fault: false,
          ends: [
            { node: "switch", port: "p" },
            { node: "kt2", port: "p" },
          ],
        },
      ],
    };
    const flow = catalog.flows.find((f) => f.id === "notfalldaten") as never;
    const pvs = two.nodes.find((n) => n.id === "pvs") as Node;
    expect(bindFlow(flow, pvs, two, catalog)[1]).toMatchObject({
      nodes: [],
      problem: { kind: "terminal-waehlen" },
    });
    expect(bindFlow(flow, pvs, two, catalog, "kt2")[1]?.nodes.at(-1)).toBe(
      "kt2",
    );
  });

  it("eine direkte Kante ersetzt keinen Pfad nach 6.0 (USB nur Terminal ↔ Primärsystem)", () => {
    const t = build();
    const wired: Topology = {
      ...t,
      edges: [
        ...t.edges,
        {
          id: "pvs-erp",
          fault: false,
          ends: [
            { node: "pvs", port: "p" },
            { node: "erp", port: "p" },
          ],
        },
      ],
    };
    const down: Topology = {
      ...t,
      nodes: t.nodes.map((n) => (n.id === "mkt" ? { ...n, fault: true } : n)),
    };
    const direct = bind("erezept", "pvs", wired)[2];
    expect(direct?.nodes).not.toEqual(["pvs", "erp"]);
    expect(bind("mobkt", "mkt", down)[2]?.nodes).toEqual([]);
  });

  it("Störung auf dem Weg: Schritt ohne Pfad statt erfundener Kante", () => {
    const t = build();
    const down: Topology = {
      ...t,
      nodes: t.nodes.map((n) => (n.id === "vpn" ? { ...n, fault: true } : n)),
    };
    const step = bind("vsdm", "pvs", down)[3];
    expect(step).toMatchObject({
      problem: { kind: "ausgefallen", at: "vpn" },
    });
    // das Paket läuft bis zum gestörten Gerät, nicht darüber hinaus
    expect(step?.nodes.at(-1)).toBe("vpn");
    expect(step?.edges).toHaveLength((step?.nodes.length ?? 0) - 1);
  });

  it("[#281] E-Rezept-FD gibt die Verordnung an die ePA weiter, ohne ePA entfällt der Schritt", () => {
    const letzter = bind("erezept", "pvs").at(-1);
    expect(letzter?.nodes.at(0)).toBe("erp");
    expect(letzter?.nodes.at(-1)).toBe("epa");
    expect(letzter?.edges).toHaveLength(2);
    const t = build();
    const gestoert: Topology = {
      ...t,
      nodes: t.nodes.map((n) => (n.id === "epa" ? { ...n, fault: true } : n)),
    };
    for (const ohne of [build(["epa"]), gestoert]) {
      const steps = bind("erezept", "pvs", ohne);
      expect(steps).toHaveLength(9);
      expect(steps.every((s) => !s.problem)).toBe(true);
    }
  });

  it("fehlendes Gerät: Schritt ohne Pfad statt Absturz", () => {
    expect(bind("erezept", "pvs", build(["erp"])).at(-1)).toMatchObject({
      nodes: [],
      problem: { kind: "fehlt" },
    });
  });
});

describe("Zustandsautomat (FR-9, FR-10)", () => {
  const run = (...evs: SimEvent[]) =>
    evs.reduce<Sim>((s, e) => simStep(s, e, 3), IDLE);

  it("läuft von idle über running und paused bis done", () => {
    expect(run("start")).toMatchObject({ status: "running", step: 0 });
    expect(run("start", "pause")).toMatchObject({ status: "paused" });
    expect(run("start", "pause", "resume")).toMatchObject({
      status: "running",
    });
    expect(run("start", "next", "next")).toMatchObject({
      step: 2,
      status: "running",
    });
    expect(run("start", "next", "next", "next")).toMatchObject({
      status: "done",
      step: 2,
    });
  });

  it("Sprung auf einen Schritt (#260): Status bleibt, aus done Pause, begrenzt", () => {
    expect(run("start", { goto: 2 })).toMatchObject({
      status: "running",
      step: 2,
    });
    expect(run("start", "pause", { goto: 1 })).toMatchObject({
      status: "paused",
      step: 1,
    });
    expect(run("start", "next", "next", "next", { goto: 0 })).toMatchObject({
      status: "paused",
      step: 0,
    });
    expect(run("start", { goto: 9 }).step).toBe(2);
    expect(run("start", { goto: -1 }).step).toBe(0);
    expect(run({ goto: 1 }).status).toBe("idle");
    expect(run("start", "cancel", { goto: 1 }).status).toBe("cancelled");
  });

  it("Schritt zurück bleibt bei 0 und öffnet done wieder", () => {
    expect(run("start", "prev")).toMatchObject({ step: 0 });
    expect(run("start", "next", "prev")).toMatchObject({ step: 0 });
    expect(run("start", "next", "next", "next", "prev")).toMatchObject({
      status: "paused",
      step: 2,
    });
  });

  it("Tempo ändert die Verweildauer", () => {
    expect(run({ tempo: 2 }).tempo).toBe(2);
    expect(stepDelayMs(2)).toBeLessThan(stepDelayMs(0.5));
  });

  it("[#495] lange Strecken dauern länger, kurze Schritte füllen ihre Zeit", () => {
    const [short = 0, long = 0] = travelTimes([100, 3000], 0.5);
    expect(short).toBe(500);
    expect(long).toBe(3400);
    expect(travelTimes([100], 1)).toEqual([1500]);
  });

  it.each<[string, SimEvent[]]>([
    ["idle", []],
    ["running", ["start"]],
    ["paused", ["start", "pause"]],
    ["done", ["start", "next", "next", "next"]],
    ["cancelled", ["cancel"]],
  ])("Abbrechen aus %s führt nach cancelled", (_, evs) => {
    expect(run(...evs, "cancel").status).toBe("cancelled");
  });

  it("cancelled ist endgültig", () => {
    expect(run("cancel", "start", "resume", "next").status).toBe("cancelled");
  });
});

describe("bindFlow: Schritte außerhalb der Topologie (Rolle E)", () => {
  it("nennt das Gerät der Topologie-Seite als Anker, E→E hat keinen", () => {
    expect(bind("tim", "timc")[1]?.anchor).toBe("tim");
    const card = bind("cardlinkErp", "avs");
    expect(card[0]?.anchor).toBeUndefined();
    expect(card[1]?.anchor).toBe("cardlink");
  });
});

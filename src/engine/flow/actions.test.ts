import { describe, expect, it } from "vitest";
import type { AnyCard, Node, Topology } from "../../schema";
import { loadCatalog } from "../../schema/loadCatalog";
import { availableActions } from "./actions";
import { issueToken } from "./tokens";
import { MESSAGES } from "../network/cards";
import { bindFlow, bindRun } from "./bindFlow";

const catalog = loadCatalog();

const TYPES: Record<string, string> = {
  pvs: "pvs",
  kis: "kis",
  avs: "avs",
  pflege: "pflege",
  ris: "ris",
  lis: "lis",
  pc: "pc",
  tab: "tab",
  kimcm: "kimcm",
  timc: "timc",
  kt: "kt",
  mkt: "mkt",
  cardlink: "cardlink",
  sw: "switch",
  srv: "server",
  ap: "ap",
  kon: "kon",
  rt: "router",
  net: "internet",
  vpn: "vpn",
  zn: "zentral",
  vsdm: "vsdm",
  erp: "erp",
  idp: "idp",
  idpsek: "idpsek",
  kim: "kim",
  tim: "tim",
  epa: "epa",
  popp: "popp",
  zeta: "zeta",
  vsdm2: "vsdm2",
  erpapp: "erpapp",
  epaapp: "epaapp",
  vzd: "vzd",
  kk: "kk",
};
const egk = (pinActive = true): AnyCard => ({
  kind: "egk",
  expires: "2027-01-01",
  pinActive,
});
const pin = (kind: "hba" | "smcb", unlocked = true): AnyCard => ({
  kind,
  expires: "2027-01-01",
  unlocked,
});

const CARDS: Record<string, AnyCard[]> = {
  kt: [egk(), pin("hba"), pin("smcb")],
  mkt: [egk(), pin("hba")],
  cardlink: [egk(false)],
  erpapp: [egk(false)],
};

// Praxis mit allen Geräten: alles hängt am Switch, Konnektor → Router → Internet → VPN → Zentrales Netz.
const lan = [
  "pvs",
  "kis",
  "avs",
  "pflege",
  "ris",
  "lis",
  "kimcm",
  "kt",
  "kon",
  "ap",
];
// Dritter Wert `true`: Kante „läuft auf“ (Software auf Rechner).
const links: [string, string, true?][] = [
  ...lan.map((n): [string, string] => ["sw", n]),
  ["sw", "srv"],
  ["srv", "kis", true],
  ["tab", "ap"],
  ["cardlink", "kon"],
  ["kon", "rt"],
  ["rt", "net"],
  ["net", "vpn"],
  ["vpn", "zn"],
  ["timc", "net"],
  ["erpapp", "net"],
  ["epaapp", "net"],
  ...["vsdm", "erp", "idp", "idpsek", "kim", "epa", "popp", "vzd"].map(
    (s): [string, string] => ["zn", s],
  ),
  ...["erp", "idp", "idpsek", "epa", "tim", "popp", "zeta"].map(
    (s): [string, string] => ["net", s],
  ),
  ["zeta", "vsdm2"],
  ["kim", "kk"],
];
const full = (): Topology => ({
  name: "t",
  description: "",
  simDate: "2026-11-01",
  zones: [],
  nodes: Object.entries(TYPES).map(([id, type]) => ({
    id,
    type,
    position: { x: 0, y: 0 },
    fault: false,
    ...(CARDS[id] ? { cards: CARDS[id] } : {}),
  })),
  edges: links.map(([a, b, host]) => ({
    id: `${a}-${b}`,
    fault: false,
    ends: [
      { node: a, port: host ? "soft" : "p" },
      { node: b, port: host ? "host" : "p" },
    ],
  })),
});

const without = (t: Topology, ...ids: string[]): Topology => ({
  ...t,
  nodes: t.nodes.filter((n) => !ids.includes(n.id)),
  edges: t.edges.filter((e) => e.ends.every((x) => !ids.includes(x.node))),
});
const faulty = (t: Topology, id: string): Topology => ({
  ...t,
  nodes: t.nodes.map((n) => (n.id === id ? { ...n, fault: true } : n)),
});
const edit = (t: Topology, id: string, f: (n: Node) => Node): Topology => ({
  ...t,
  nodes: t.nodes.map((n) => (n.id === id ? f(n) : n)),
});
// Praxis ohne Zugang: der Router hängt zusätzlich am Switch.
const routerAmSwitch = (t: Topology): Topology => ({
  ...t,
  edges: [
    ...t.edges,
    {
      id: "sw-rt",
      fault: false,
      ends: [
        { node: "sw", port: "p" },
        { node: "rt", port: "p" },
      ],
    },
  ],
});
const ohneZugang = (t: Topology) => without(routerAmSwitch(t), "kon");
const cards = (t: Topology, id: string, f: (c: AnyCard[]) => AnyCard[]) =>
  edit(t, id, (n) => ({ ...n, cards: f(n.cards ?? []) }));
const drop = (t: Topology, id: string, ...kinds: string[]) =>
  cards(t, id, (c) => c.filter((x) => !kinds.includes(x.kind)));

const state = (t: Topology, trigger: string, action: string) => {
  const node = t.nodes.find((n) => n.id === trigger) as Node;
  return availableActions(node, t, catalog).find((a) => a.id === action);
};

// Je Aktion: Auslöser, eine Störung und die erwartete Begründung (K-3, K-4, K-7 und Bausteine 6.1).
const cases: [
  action: string,
  trigger: string,
  break_: (t: Topology) => Topology,
  reason: string | RegExp,
][] = [
  [
    "erezept-ausstellen",
    "pvs",
    (t) => drop(t, "kt", "hba"),
    "Keine HBA gesteckt.",
  ],
  [
    "erezept-zuweisen",
    "pvs",
    (t) => without(t, "kimcm"),
    "KIM-Clientmodul fehlt in der Topologie.",
  ],
  [
    "epa-dokumente-einsehen",
    "pvs",
    (t) => without(t, "epa"),
    /fehlt in der Topologie/,
  ],
  [
    "eau-senden",
    "pvs",
    (t) => without(t, "kimcm"),
    "KIM-Clientmodul fehlt in der Topologie.",
  ],
  [
    "earztbrief-kim",
    "ris",
    (t) =>
      cards(t, "kt", (c) =>
        c.map((x) => (x.kind === "hba" ? { ...x, unlocked: false } : x)),
      ),
    "HBA ist nicht freigeschaltet. Stecke die Karte neu und wähle „per PIN freigeschaltet“.",
  ],
  ["kim-senden", "pflege", (t) => without(t, "kim"), /fehlt in der Topologie/],
  [
    "erezept-quittung-abrufen",
    "avs",
    (t) => without(t, "erp"),
    /fehlt in der Topologie/,
  ],
  [
    "erezept-zurueckgeben",
    "avs",
    (t) => drop(t, "kt", "smcb"),
    "Keine SMC-B gesteckt.",
  ],
  [
    "medikationsplan-schreiben-avs",
    "avs",
    (t) => drop(t, "kt", "egk"),
    "Keine eGK gesteckt.",
  ],
  [
    "eau-epa-hochladen",
    "pvs",
    (t) => without(t, "epa"),
    /fehlt in der Topologie/,
  ],
  [
    "befund-epa-hochladen",
    "lis",
    (t) =>
      cards(t, "kt", (c) =>
        c.map((x) => (x.kind === "smcb" ? { ...x, expires: "2026-01-01" } : x)),
      ),
    "SMC-B ist seit 01.01.2026 abgelaufen.",
  ],
  [
    "epa-medikationsliste-einsehen",
    "avs",
    (t) => without(t, "vsdm", "popp"),
    / Oder: /,
  ],
  [
    "zeta-anmelden",
    "pvs",
    (t) => without(t, "zeta"),
    "ZETA Guard fehlt in der Topologie.",
  ],
  [
    "popp-token-beantragen",
    "pvs",
    (t) => drop(t, "kt", "egk"),
    "Keine eGK gesteckt.",
  ],
  [
    "notfalldaten-schreiben",
    "pvs",
    (t) => drop(t, "kt", "egk"),
    "Keine eGK gesteckt.",
  ],
  [
    "erklaerungen-schreiben",
    "pvs",
    (t) => drop(t, "kt", "hba", "smcb"),
    / Oder: /,
  ],
  [
    "notfalldaten-lesen",
    "pvs",
    (t) => without(t, "kon"),
    /Konnektor oder TI-Gateway/,
  ],
  [
    "medikationsplan-schreiben",
    "pvs",
    (t) =>
      cards(t, "kt", (c) => c.map((x) => (x.kind === "egk" ? egk(false) : x))),
    MESSAGES.emp,
  ],
  [
    "medikationsplan-lesen",
    "pvs",
    (t) => without(t, "kon"),
    /Konnektor oder TI-Gateway/,
  ],
  [
    "medikationsplan-lesen-avs",
    "avs",
    (t) =>
      cards(t, "kt", (c) => c.map((x) => (x.kind === "egk" ? egk(false) : x))),
    MESSAGES.emp,
  ],
  [
    "vsdm-pruefen",
    "pvs",
    (t) => without(t, "vpn"),
    "Kein VPN-Zugangsdienst im Netz.",
  ],
  [
    "erezept-einloesen-egk",
    "avs",
    (t) => without(t, "vsdm"),
    /fehlt in der Topologie/,
  ],
  [
    "erezept-einloesen-code",
    "avs",
    (t) => without(t, "erp"),
    /fehlt in der Topologie/,
  ],
  [
    "erezept-cardlink-einloesen",
    "avs",
    (t) => without(t, "cardlink"),
    /fehlt in der Topologie/,
  ],
  [
    "epa-dokument-pflege",
    "pflege",
    (t) =>
      cards(t, "kt", (c) =>
        c.map((x) => (x.kind === "smcb" ? { ...x, unlocked: false } : x)),
      ),
    "SMC-B ist nicht freigeschaltet. Stecke die Karte neu und wähle „per PIN freigeschaltet“.",
  ],
  ["mkt-egk-offline-einlesen", "mkt", (t) => drop(t, "mkt", "hba"), / Oder: /],
  [
    "mkt-daten-uebergeben",
    "mkt",
    (t) => without(t, "pvs", "kis", "avs", "pflege"),
    /fehlt in der Topologie/,
  ],
  [
    "cardlink-vsdm-pruefen",
    "cardlink",
    (t) => drop(t, "kt", "smcb"),
    "Keine SMC-B gesteckt.",
  ],
  ["tim-senden", "timc", (t) => without(t, "tim"), /fehlt in der Topologie/],
  [
    "erezept-app-abrufen",
    "erpapp",
    (t) => without(t, "erp"),
    /fehlt in der Topologie/,
  ],
  [
    "erezept-app-abrufen-egk",
    "erpapp",
    (t) => without(t, "idp"),
    /fehlt in der Topologie/,
  ],
  [
    "epa-app-ansehen",
    "epaapp",
    (t) => without(t, "idpsek"),
    /fehlt in der Topologie/,
  ],
];

describe("T-402 availableActions: je Aktion aktiv und ausgegraut", () => {
  it("deckt jede Katalogaktion ab", () => {
    // `vsdm2-pruefen` und `erezept-popp-einloesen` brauchen Token und haben eigene Tests unten; die Aktionen des Dienst-Smartphones stehen in mobil.test.ts, KIM abholen und das zugewiesene Rezept brauchen eine Nachricht (kim.test.ts, austausch.test.ts)
    expect(cases.map((c) => c[0]).sort()).toEqual(
      catalog.actions
        .map((a) => a.id)
        .filter(
          (id) =>
            ![
              "vsdm2-pruefen",
              "erezept-popp-einloesen",
              "zeta-anmelden-hsmb",
              "epa-gateway",
              "kim-abholen",
              "erezept-zugewiesen-einloesen",
            ].includes(id),
        )
        .sort(),
    );
  });

  it.each(cases)("%s ist in der vollen Praxis aktiv", (action, trigger) => {
    // Der PoPP-Token setzt die ZETA-Anmeldung voraus (#342)
    const t =
      action === "popp-token-beantragen"
        ? { ...full(), tokens: { zeta: full().simDate } }
        : full();
    expect(state(t, trigger, action)).toMatchObject({
      enabled: true,
    });
  });

  it("[#342] E-Rezept-App mit GesundheitsID verlangt auch den IDP-Dienst", () => {
    for (const idp of ["idp", "idpsek"])
      expect(
        state(without(full(), idp), "erpapp", "erezept-app-abrufen")?.enabled,
        idp,
      ).toBe(false);
  });

  it("[#338] E-Rezept und ePA verlangen den IDP", () => {
    const ids = [
      "erezept-ausstellen",
      "eau-epa-hochladen",
      "befund-epa-hochladen",
      "epa-medikationsliste-einsehen",
      "erezept-einloesen-egk",
      "erezept-einloesen-code",
      "erezept-cardlink-einloesen",
      "epa-dokument-pflege",
    ];
    for (const id of ids) {
      const trigger = cases.find((c) => c[0] === id)?.[1] ?? "";
      const s = state(without(full(), "idp"), trigger, id);
      expect(s?.enabled, id).toBe(false);
      expect(s?.disabledReason, id).toMatch(/IDP.*fehlt in der Topologie/);
    }
  });

  it.each(cases)(
    "%s ist ausgegraut mit Begründung",
    (action, trigger, break_, reason) => {
      const s = state(break_(full()), trigger, action);
      expect(s?.enabled).toBe(false);
      if (typeof reason === "string") expect(s?.disabledReason).toBe(reason);
      else expect(s?.disabledReason).toMatch(reason);
    },
  );

  it("[#323] zeta-anmelden läuft ohne IDP", () => {
    expect(state(without(full(), "idp"), "pvs", "zeta-anmelden")).toMatchObject(
      { enabled: true },
    );
  });
});

describe("T-402 Pfad, Karten, Terminal", () => {
  it("K-3: abgelaufene Karte zählt als nicht gesteckt, Datum aus simDate", () => {
    const t = { ...full(), simDate: "2027-06-01" };
    expect(state(t, "pvs", "erezept-ausstellen")?.disabledReason).toBe(
      "HBA ist seit 01.01.2027 abgelaufen.",
    );
  });

  it("K-4: gesperrte SMC-B sperrt PIN-pflichtige Aktionen", () => {
    const t = cards(full(), "kt", (c) =>
      c.map((x) => (x.kind === "smcb" ? { ...x, unlocked: false } : x)),
    );
    expect(state(t, "pvs", "kim-senden")?.disabledReason).toBe(
      "SMC-B ist nicht freigeschaltet. Stecke die Karte neu und wähle „per PIN freigeschaltet“. Oder: Kein HSM-B im TI-Gateway gesteckt.",
    );
  });

  it("K-7: ohne eGK-PIN keine Medikationsplan-Aktion", () => {
    const t = cards(full(), "kt", (c) =>
      c.map((x) => (x.kind === "egk" ? egk(false) : x)),
    );
    expect(state(t, "pvs", "medikationsplan-lesen")?.disabledReason).toBe(
      MESSAGES.emp,
    );
    expect(state(t, "pvs", "notfalldaten-lesen")?.enabled).toBe(true);
  });

  it("eHealth-KT bietet keine Aktionen an (Issue #219)", () => {
    const t = full();
    const kt = t.nodes.find((n) => n.id === "kt");
    expect(kt).toBeDefined();
    expect(availableActions(kt as Node, t, catalog)).toEqual([]);
  });

  it("Störung einer Kante unterbricht den Pfad", () => {
    const t = full();
    t.edges = t.edges.map((e) =>
      e.id === "net-vpn" ? { ...e, fault: true } : e,
    );
    expect(state(t, "pvs", "vsdm-pruefen")).toMatchObject({
      enabled: true,
      outage: "Verbindung",
    });
  });

  it("zwei Terminals ohne Zuordnung: Kartenterminal wählen, mit Arbeitsplatz nicht", () => {
    let t = full();
    t = {
      ...t,
      nodes: [
        ...t.nodes,
        {
          id: "kt2",
          type: "kt",
          position: { x: 0, y: 0 },
          fault: false,
          cards: CARDS.kt,
        },
      ],
      edges: [
        ...t.edges,
        {
          id: "sw-kt2",
          fault: false,
          ends: [
            { node: "sw", port: "p" },
            { node: "kt2", port: "p" },
          ],
        },
      ],
    };
    expect(state(t, "pvs", "erezept-ausstellen")?.chooseTerminal).toEqual([
      "kt",
      "kt2",
    ]);
    t = edit(
      edit(t, "pvs", (n) => ({ ...n, config: { workplace: "AP-1" } })),
      "kt",
      (n) => ({ ...n, config: { workplace: "AP-1" } }),
    );
    const s = state(t, "pvs", "erezept-ausstellen");
    expect(s?.enabled).toBe(true);
    expect(s?.chooseTerminal).toBeUndefined();
  });

  it("Terminalwahl zählt nur Karten aus dem erfüllten any-Zweig", () => {
    // Befugnis über PoPP (kein VSDM): die eGK in zwei Terminals ist dafür egal.
    let t = without(full(), "vsdm");
    t = {
      ...t,
      nodes: [
        ...t.nodes,
        {
          id: "kt2",
          type: "kt",
          position: { x: 0, y: 0 },
          fault: false,
          cards: [egk()],
        },
      ],
      edges: [
        ...t.edges,
        {
          id: "sw-kt2",
          fault: false,
          ends: [
            { node: "sw", port: "p" },
            { node: "kt2", port: "p" },
          ],
        },
      ],
    };
    const s = state(t, "avs", "epa-medikationsliste-einsehen");
    expect(s?.enabled).toBe(true);
    expect(s?.chooseTerminal).toBeUndefined();
  });

  it("Karten auf verschiedene Terminals des Zugangs verteilt zählen zusammen (6.1)", () => {
    let t = drop(full(), "kt", "egk");
    t = {
      ...t,
      nodes: [
        ...t.nodes,
        {
          id: "kt2",
          type: "kt",
          position: { x: 0, y: 0 },
          fault: false,
          cards: [egk()],
        },
      ],
      edges: [
        ...t.edges,
        {
          id: "sw-kt2",
          fault: false,
          ends: [
            { node: "sw", port: "p" },
            { node: "kt2", port: "p" },
          ],
        },
      ],
    };
    const s = state(t, "pvs", "notfalldaten-lesen");
    expect(s?.enabled).toBe(true);
    expect(s?.chooseTerminal).toBeUndefined();
  });

  it("Preset praxis: Karten auf kt1 und kt2 verteilt, Aktionen am PC aktiv", () => {
    const t = catalog.presets.find((p) => p.id === "praxis")
      ?.topology as Topology;
    const pvs = t.nodes.find((n) => n.type === "pc") as Node;
    const byId = new Map(
      availableActions(pvs, t, catalog).map((a) => [a.id, a]),
    );
    expect(byId.get("vsdm-pruefen")?.enabled).toBe(true);
    expect(byId.get("notfalldaten-lesen")?.enabled).toBe(true);
  });

  it("6.0 Issue #70: Menü und Player wählen dasselbe Terminal (Preset praxis, E-Rezept ausstellen)", () => {
    const t = catalog.presets.find((p) => p.id === "praxis")
      ?.topology as Topology;
    const pvs = t.nodes.find((n) => n.type === "pc") as Node;
    const a = availableActions(pvs, t, catalog).find(
      (x) => x.id === "erezept-ausstellen",
    );
    const action = catalog.actions.find((x) => x.id === "erezept-ausstellen");
    const flow = catalog.flows.find((f) => f.id === action?.flow) as never;
    expect(a?.chooseTerminal).toBeUndefined();
    const steps = bindFlow(flow, pvs, t, catalog, a?.terminal);
    expect(steps.map((s) => s.problem?.kind)).not.toContain("terminal-waehlen");
  });

  it("6.0 Issue #70: Karten in verschiedenen Terminals binden kein Terminal vor", () => {
    const base = catalog.presets.find((p) => p.id === "praxis")
      ?.topology as Topology;
    const pvs = base.nodes.find((n) => n.type === "pc") as Node;
    const all = base.nodes.flatMap((n) => n.cards ?? []);
    const hba = all.find((c) => c.kind === "hba") as AnyCard;
    const smcb = all.find((c) => c.kind === "smcb") as AnyCard;
    const [k1, k2] = base.nodes.filter((n) => n.type === "kt");
    let t = base;
    for (const n of [k1, k2]) t = drop(t, n?.id ?? "", "hba", "smcb");
    t = cards(t, k1?.id ?? "", (c) => [...c, hba]);
    t = cards(t, k2?.id ?? "", (c) => [...c, smcb]);
    const a = state(t, pvs.id, "erezept-ausstellen");
    expect(a?.enabled).toBe(true);
    expect(a?.terminal).toBeUndefined();
    expect(a?.chooseTerminal).toBeUndefined();
  });

  it("PC und Tablet bieten die Aktionen ihrer Software an", () => {
    const ids = (t: Topology, n: string) =>
      availableActions(t.nodes.find((x) => x.id === n) as Node, t, catalog).map(
        (a) => a.id,
      );
    // Das PVS läuft auf dem PC („läuft auf“), die Software selbst bietet dann nichts an.
    const mitHost = (t: Topology): Topology => ({
      ...t,
      edges: [
        ...t.edges,
        {
          id: "pc-pvs",
          fault: false,
          ends: [
            { node: "pc", port: "soft" },
            { node: "pvs", port: "host" },
          ],
        },
      ],
    });
    expect(ids(mitHost(full()), "pc")).toContain("erezept-ausstellen");
    expect(ids(mitHost(full()), "pc")).not.toContain("erezept-einloesen-code");
    expect(ids(mitHost(full()), "pvs")).toEqual([]);
    expect(ids(full(), "tab")).toContain("erezept-ausstellen");
    // Ein ausgefallenes PVS lässt die Aktionen bis zu ihm laufen (#652).
    expect(ids(faulty(mitHost(full()), "pvs"), "pc")).toContain(
      "erezept-ausstellen",
    );
    expect(ids(without(mitHost(full()), "pvs", "kis", "avs"), "pc")).toEqual(
      [],
    );
  });
});

describe("Token-Bausteine (#203)", () => {
  const tokenCatalog = (need: "zetaToken" | "poppToken") => ({
    ...catalog,
    actions: [
      {
        id: "x",
        name: "X",
        category: "X",
        offeredBy: { types: ["pvs"] },
        requires: { need },
        flow: "erezept",
        source: ["arch"],
        status: "bestätigt" as const,
      },
    ],
  });
  const stateOf = (t: Topology, need: "zetaToken" | "poppToken") =>
    availableActions(
      t.nodes.find((n) => n.id === "pvs") as Node,
      t,
      tokenCatalog(need),
    )[0];
  const withTokens = (tokens: Topology["tokens"]): Topology => ({
    ...full(),
    ...(tokens && { tokens }),
  });

  it("ZETA-Token ist am Ausstellungstag erfüllt, am Folgetag und ohne Token nicht", () => {
    expect(
      stateOf(withTokens({ zeta: "2026-11-01" }), "zetaToken")?.enabled,
    ).toBe(true);
    const nextDay = {
      ...withTokens({ zeta: "2026-11-01" }),
      simDate: "2026-11-02",
    };
    const s = stateOf(nextDay, "zetaToken");
    expect(s?.enabled).toBe(false);
    expect(s?.disabledReason).toContain("ZETA-Token");
    for (const tokens of [undefined, {}, { zeta: "2026-11-02" }])
      expect(stateOf(withTokens(tokens), "zetaToken")?.enabled).toBe(false);
  });

  it("PoPP-Token ist für die ausgestellte eGK erfüllt, sonst nicht", () => {
    const mitId = (id: string): Topology =>
      cards(withTokens({ popp: ["egk-1"] }), "kt", (c) =>
        c.map((x) => (x.kind === "egk" ? { ...x, id } : x)),
      );
    expect(stateOf(mitId("egk-1"), "poppToken")?.enabled).toBe(true);
    const other = stateOf(mitId("egk-2"), "poppToken");
    expect(other?.enabled).toBe(false);
    expect(other?.disabledReason).toContain("PoPP-Token");
    for (const tokens of [undefined, {}, { popp: [] }])
      expect(stateOf(withTokens(tokens), "poppToken")?.enabled).toBe(false);
    // eGK ohne id kann keinen Token tragen
    expect(stateOf(withTokens({ popp: ["egk-1"] }), "poppToken")?.enabled).toBe(
      false,
    );
  });
});

describe("TI-2.0-Aktionen (#204)", () => {
  const pvs = (t: Topology) => t.nodes.find((n) => n.id === "pvs") as Node;
  const action = (id: string) =>
    catalog.actions.find(
      (a) => a.id === id,
    ) as (typeof catalog.actions)[number];
  const noTokens = (t: Topology): Topology => ({ ...t, tokens: {} });
  // Beide Token für die eGK im Terminal (id vergeben)
  const ready = (): Topology => ({
    ...cards(full(), "kt", (c) =>
      c.map((x) => (x.kind === "egk" ? { ...x, id: "egk-1" } : x)),
    ),
    tokens: { zeta: "2026-11-01", popp: ["egk-1"] },
  });

  const TI2 = catalog.actions
    .filter((a) => ["zeta", "popp", "vsdm2"].includes(a.flow))
    .map((a) => a.id);

  it("mit Konnektor laufen alle drei Aktionen (#274)", () => {
    for (const id of TI2) {
      const a = state(ready(), "pvs", id);
      expect(a?.enabled, id).toBe(true);
      // vsdm2 braucht keine Karte, also auch kein Terminal
      if (id !== "vsdm2-pruefen") expect(a?.terminal, id).toBe("kt");
    }
  });

  it("ohne Zugang ist das Kartenterminal nicht nutzbar (#274)", () => {
    const t = ohneZugang(ready());
    for (const id of [...TI2, "vsdm-pruefen"])
      expect(state(t, "pvs", id), id).toMatchObject({
        enabled: false,
        disabledReason: "Im Netz fehlt ein Konnektor oder TI-Gateway.",
      });
  });

  it("Konnektor ausgefallen: Aktionen mit Karte im Terminal laufen in den Ausfall (#274, #652)", () => {
    const t = faulty(routerAmSwitch(ready()), "kon");
    // Der Ablauf von VSDM 2.0 führt nicht über den Konnektor: dort bleibt die Sperre mit Grund.
    for (const id of [...TI2, "vsdm-pruefen"])
      expect(state(t, "pvs", id), id).toMatchObject(
        id === "vsdm2-pruefen"
          ? {
              enabled: false,
              disabledReason: expect.stringContaining("ausgefallen") as string,
            }
          : { enabled: true, outage: expect.any(String) as string },
      );
  });

  it("der Weg zu ZETA Guard und PoPP-Service braucht kein VPN (#274)", () => {
    const t = without(ready(), "vpn");
    for (const id of TI2) expect(state(t, "pvs", id)?.enabled, id).toBe(true);
  });

  it("ZETA und PoPP erreichen das Kartenterminal über den Zugang (#274)", () => {
    const t = routerAmSwitch(ready());
    const nodes = (id: string) => {
      const flow = catalog.flows.find((f) => f.id === id) as NonNullable<
        (typeof catalog.flows)[number]
      >;
      const steps = bindFlow(flow, pvs(t), t, catalog);
      for (const s of steps) expect(s.problem, id).toBeUndefined();
      return steps.map((s) => s.nodes);
    };
    expect(nodes("zeta").slice(0, 4)).toEqual([
      ["pvs", "sw", "kon"],
      ["kon", "sw", "kt"],
      ["kt", "sw", "kon"],
      ["kon", "sw", "pvs"],
    ]);
    expect(nodes("popp")[1]).toEqual(["kt", "sw", "kon", "sw", "pvs"]);
  });

  it("PoPP-Token: braucht eine freigeschaltete SMC-B oder ein HSM-B (#274)", () => {
    expect(
      state(drop(full(), "kt", "smcb"), "pvs", "popp-token-beantragen"),
    ).toMatchObject({
      enabled: false,
      disabledReason:
        "Keine SMC-B gesteckt. Oder: Kein HSM-B im TI-Gateway gesteckt.",
    });
  });

  describe("[K-13] Standardkartenleser am Rechner (#283)", () => {
    // PVS läuft auf dem PC, der Leser hängt per USB daran
    const mitLeser = (t: Topology, leserKarten = [egk(false)]): Topology => ({
      ...t,
      nodes: [
        ...t.nodes,
        {
          id: "leser",
          type: "leser",
          position: { x: 0, y: 0 },
          fault: false,
          cards: leserKarten,
        },
      ],
      edges: [
        ...t.edges.filter((e) => e.id !== "sw-pvs"),
        ...(
          [
            ["sw", "p", "pc", "eth0"],
            ["pc", "soft", "pvs", "host"],
            ["leser", "usb0", "pc", "usb0"],
          ] as const
        ).map(([a, pa, b, pb]) => ({
          id: `${a}-${b}`,
          fault: false,
          ends: [
            { node: a, port: pa },
            { node: b, port: pb },
          ] as Topology["edges"][number]["ends"],
        })),
      ],
    });
    const popp = "popp-token-beantragen";
    const ohneEgk = () => mitLeser(drop(ready(), "kt", "egk"));
    const pc = (t: Topology) => t.nodes.find((n) => n.id === "pc") as Node;

    it("eGK im Leser genügt für PoPP, der Ablauf startet am Leser und der Token gilt für seine eGK", () => {
      const t = { ...ohneEgk(), tokens: { zeta: ohneEgk().simDate } };
      const a = state(t, "pc", popp);
      expect(a).toMatchObject({ enabled: true, terminal: "leser" });
      const flow = catalog.flows.find((f) => f.id === "popp") as NonNullable<
        (typeof catalog.flows)[number]
      >;
      const egkSchritt = bindFlow(flow, pc(t), t, catalog, a?.terminal)[1];
      expect(egkSchritt?.nodes).toEqual(["leser", "pc", "pvs"]);
      expect(egkSchritt?.text).toContain("Standardkartenleser");
      const danach = issueToken("popp", pc(t), t, catalog, a?.terminal);
      expect(danach.tokens?.popp).toHaveLength(1);
      expect(
        state(
          { ...danach, tokens: { ...danach.tokens, zeta: t.simDate } },
          "pc",
          "vsdm2-pruefen",
        )?.enabled,
      ).toBe(true);
    });

    it("SMC-B oder HSM-B bleibt nötig, die VSDM-Prüfung nimmt den Leser nicht", () => {
      expect(
        state(mitLeser(drop(ready(), "kt", "egk", "smcb")), "pc", popp)
          ?.disabledReason,
      ).toContain("Keine SMC-B gesteckt.");
      expect(state(ohneEgk(), "pc", "vsdm-pruefen")?.enabled).toBe(false);
    });

    it("leerer Leser: Begründung nennt die Karte; eGK in Leser und Terminal: die App fragt", () => {
      expect(
        state(mitLeser(drop(ready(), "kt", "egk"), []), "pc", popp)
          ?.disabledReason,
      ).toBe("Keine eGK gesteckt.");
      expect(state(mitLeser(ready()), "pc", popp)?.chooseTerminal).toEqual([
        "kt",
        "leser",
      ]);
    });
  });

  it("Router fehlt: TI 2.0 gesperrt, Router ausgefallen: läuft hinein (#215, #652)", () => {
    for (const id of ["zeta-anmelden", "popp-token-beantragen"]) {
      expect(state(without(ready(), "rt"), "pvs", id)?.enabled, id).toBe(false);
      expect(state(faulty(ready(), "rt"), "pvs", id)?.outage, id).toBeDefined();
    }
  });

  it("Konnektor ausgefallen: ein TI-1.0-Ablauf meldet weiter das Problem (#215)", () => {
    const t = faulty(routerAmSwitch(ready()), "kon");
    const flow = catalog.flows.find((f) => f.id === "vsdm") as NonNullable<
      (typeof catalog.flows)[number]
    >;
    expect(
      bindFlow(flow, pvs(t), t, catalog, "kt").some((s) => s.problem),
    ).toBe(true);
  });

  it("ZETA-Anmeldung: nur mit freigeschalteter SMC-B", () => {
    const locked = cards(full(), "kt", (c) =>
      c.map((x) => (x.kind === "smcb" ? { ...x, unlocked: false } : x)),
    );
    expect(state(locked, "pvs", "zeta-anmelden")).toMatchObject({
      enabled: false,
      disabledReason:
        "SMC-B ist nicht freigeschaltet. Stecke die Karte neu und wähle „per PIN freigeschaltet“.",
    });
  });

  it("PoPP-Token: nur mit erreichbarem PoPP-Service", () => {
    expect(
      state(without(full(), "popp"), "pvs", "popp-token-beantragen")?.enabled,
    ).toBe(false);
  });

  it("VSDM 2.0: nennt die erste fehlende Bedingung; vsdm bleibt daneben wählbar", () => {
    const t = ready();
    expect(
      state(noTokens(t), "pvs", "vsdm2-pruefen")?.disabledReason,
    ).toContain("ZETA-Token");
    const zeta = { ...t, tokens: { zeta: t.simDate } };
    expect(state(zeta, "pvs", "vsdm2-pruefen")?.disabledReason).toContain(
      "PoPP-Token",
    );
    expect(state(t, "pvs", "vsdm2-pruefen")?.enabled).toBe(true);
    expect(state(t, "pvs", "vsdm-pruefen")?.enabled).toBe(true);
    expect(
      state(without(t, "vsdm2"), "pvs", "vsdm2-pruefen")?.disabledReason,
    ).toContain("fehlt in der Topologie");
    // Verbindung unterbrochen: ZETA Guard ausgefallen
    expect(state(faulty(t, "zeta"), "pvs", "vsdm2-pruefen")).toMatchObject({
      enabled: true,
      outage: expect.any(String) as string,
    });
    // Tageswechsel: wieder eine ZETA-Anmeldung nötig
    expect(
      state({ ...t, simDate: "2026-11-02" }, "pvs", "vsdm2-pruefen")
        ?.disabledReason,
    ).toContain("ZETA-Token");
  });

  it("[K-11] [K-12] gesperrte PIN und gesperrte Karte sperren das E-Rezept (#286)", () => {
    const mit = (extra: object) =>
      cards(full(), "kt", (c) =>
        c.map((x) => (x.kind === "hba" ? { ...x, ...extra } : x)),
      );
    const erezept = (t: Topology) =>
      availableActions(pvs(t), t, catalog).find(
        (a) => a.id === "erezept-ausstellen",
      );
    expect(erezept(mit({}))?.enabled).toBe(true);
    expect(erezept(mit({ pinBlocked: true }))?.disabledReason).toContain("PUK");
    expect(erezept(mit({ revoked: true }))?.disabledReason).toContain("OCSP");
  });

  it("[#282] Apotheke: PoPP-Token beantragen, dann das E-Rezept damit einlösen", () => {
    const ohne = noTokens(full());
    const id = "erezept-popp-einloesen";
    expect(state(ohne, "avs", id)?.disabledReason).toContain("PoPP-Token");
    // Issue #342: Die ZETA-Anmeldung geht voraus, auch in der Apotheke.
    expect(state(ohne, "avs", "popp-token-beantragen")?.disabledReason).toBe(
      "Kein gültiger ZETA-Token für diesen Simulationstag.",
    );
    expect(state(ohne, "avs", "zeta-anmelden")?.enabled).toBe(true);
    const t = issueToken("zeta", pvs(ohne), ohne, catalog);
    expect(state(t, "avs", "popp-token-beantragen")?.enabled).toBe(true);
    const avs = t.nodes.find((n) => n.id === "avs") as Node;
    const mitToken = issueToken("popp", avs, t, catalog);
    expect(state(mitToken, "avs", id)?.enabled).toBe(true);
    expect(state(without(mitToken, "erp"), "avs", id)?.enabled).toBe(false);
  });

  it("stellt Token aus: ZETA am simDate, PoPP mit freier eGK-id", () => {
    const t = noTokens(full());
    const zeta = issueToken("zeta", pvs(t), t, catalog);
    expect(zeta.tokens?.zeta).toBe(t.simDate);
    const popp = issueToken("popp", pvs(t), t, catalog);
    expect(popp.tokens?.popp).toEqual(["egk-1"]);
    // eGK ohne id bekommt eine freie
    const ohneId = cards(t, "kt", (c) =>
      c.map((x) =>
        x.kind === "egk" ? { kind: x.kind, expires: x.expires } : x,
      ),
    );
    const neu = issueToken("popp", pvs(t), ohneId, catalog);
    const egk = neu.nodes
      .find((n) => n.id === "kt")
      ?.cards?.find((c) => c.kind === "egk");
    expect(egk?.id).toBe("egk-1");
    expect(neu.tokens?.popp).toEqual(["egk-1"]);
  });

  it("läuft das PVS auf einem PC, startet der PC alle drei Aktionen", () => {
    const base = noTokens(full());
    const t: Topology = {
      ...base,
      nodes: [
        ...base.nodes,
        { id: "pc", type: "pc", position: { x: 0, y: 0 }, fault: false },
      ],
      edges: [
        ...base.edges.filter((e) => e.ends.every((x) => x.node !== "pvs")),
        {
          id: "sw-pc",
          fault: false,
          ends: [
            { node: "sw", port: "p" },
            { node: "pc", port: "p" },
          ],
        },
        {
          id: "pc-pvs",
          fault: false,
          ends: [
            { node: "pc", port: "soft" },
            { node: "pvs", port: "host" },
          ],
        },
      ],
    };
    // Die Software löst nichts selbst aus
    expect(state(t, "pvs", "zeta-anmelden")).toBeUndefined();
    expect(state(t, "pc", "zeta-anmelden")?.enabled).toBe(true);
    const angemeldet = { ...t, tokens: { zeta: t.simDate } };
    expect(state(angemeldet, "pc", "popp-token-beantragen")?.enabled).toBe(
      true,
    );
    expect(state(t, "pc", "vsdm2-pruefen")?.disabledReason).toContain(
      "ZETA-Token",
    );
    const pc = t.nodes.find((n) => n.id === "pc") as Node;
    for (const id of [
      "zeta-anmelden",
      "popp-token-beantragen",
      "vsdm2-pruefen",
    ]) {
      const flow = catalog.flows.find((f) => f.id === action(id).flow);
      const steps = bindFlow(flow as NonNullable<typeof flow>, pc, t, catalog);
      for (const s of steps) expect(s.problem, id).toBeUndefined();
      // Der Weg der Software führt über den Rechner
      expect(
        steps.flatMap((s) => s.nodes),
        id,
      ).toContain("pc");
    }
    const mit = issueToken("popp", pc, t, catalog);
    expect(mit.tokens?.popp).toEqual(["egk-1"]);
    expect(
      state(
        { ...mit, tokens: { zeta: t.simDate, popp: ["egk-1"] } },
        "pc",
        "vsdm2-pruefen",
      )?.enabled,
    ).toBe(true);
  });

  it("jeder Ablauf bindet seine Stationen", () => {
    const schritte = {
      "zeta-anmelden": 6,
      "popp-token-beantragen": 3,
      "vsdm2-pruefen": 3,
    };
    for (const [id, n] of Object.entries(schritte)) {
      const flow = catalog.flows.find((f) => f.id === action(id).flow);
      const t = full();
      const steps = bindFlow(
        flow as NonNullable<typeof flow>,
        pvs(t),
        t,
        catalog,
      );
      expect(steps.length).toBe(n);
      for (const s of steps) expect(s.problem, id).toBeUndefined();
    }
  });
});

describe("TI-Gateway ohne VPN-Zugangsdienst (#241)", () => {
  // full() mit Gateway statt Konnektor: Router am Switch, Gateway am Router und direkt am Zentralen Netz.
  const edge = (a: string, b: string): Topology["edges"][number] => ({
    id: `${a}-${b}`,
    fault: false,
    ends: [
      { node: a, port: "p" },
      { node: b, port: "p" },
    ],
  });
  const gwTopo = (): Topology => {
    const base = without(
      edit(full(), "kon", (n) => ({ ...n, type: "gateway" })),
      "vpn",
    );
    return {
      ...base,
      edges: [
        ...base.edges.filter((e) => e.id !== "kon-rt"),
        edge("sw", "rt"),
        edge("rt", "kon"),
        edge("kon", "zn"),
        edge("net", "zn"),
      ],
    };
  };

  it("VSDM-Prüfung ist möglich, der Ablauf bindet ohne Problem", () => {
    const t = gwTopo();
    expect(state(t, "pvs", "vsdm-pruefen")?.enabled).toBe(true);
    const flow = catalog.flows.find((f) => f.id === "vsdm") as NonNullable<
      (typeof catalog.flows)[number]
    >;
    const node = t.nodes.find((n) => n.id === "pvs") as Node;
    const steps = bindFlow(flow, node, t, catalog, "kt");
    expect(steps.some((s) => s.problem)).toBe(false);
  });

  it("ohne Kante Gateway-Dienst bleibt der Dienst unerreichbar", () => {
    const t = gwTopo();
    const u = { ...t, edges: t.edges.filter((e) => e.id !== "kon-zn") };
    expect(state(u, "pvs", "vsdm-pruefen")?.enabled).toBe(false);
  });

  it("derselbe Aufbau mit Konnektor ohne VPN-Zugangsdienst bleibt gesperrt", () => {
    const t = gwTopo();
    const k = edit(t, "kon", (n) => ({ ...n, type: "kon" }));
    expect(state(k, "pvs", "vsdm-pruefen")?.enabled).toBe(false);
  });
});

describe("Aktive Aktionen scheitern nicht im Ablauf (#496, #500)", () => {
  // Zweite Praxis am TI-Gateway mit HSM-B, für die Aktionen ohne Terminal
  const amGateway = (): Topology => {
    const t = without(ohneZugang(full()), "vpn");
    const kante = (node: string) => ({
      id: `gw-${node}`,
      fault: false,
      ends: [
        { node: "gw", port: "p" },
        { node, port: "p" },
      ] as Topology["edges"][number]["ends"],
    });
    return {
      ...t,
      nodes: [
        ...t.nodes,
        {
          id: "gw",
          type: "gateway",
          position: { x: 0, y: 0 },
          fault: false,
          cards: [{ kind: "hsmb", expires: "2027-01-01", software: "pvs" }],
        },
      ],
      edges: [...t.edges, ...["rt", "net", "zn", "cardlink"].map(kante)],
    };
  };
  // Nur die eine Aktion auswerten: Der Test läuft sonst in der CI über eine Minute.
  const nur = (id: string) => ({
    ...catalog,
    actions: catalog.actions.filter((a) => a.id === id),
  });
  const aktiv = (n: Node, t: Topology, id: string) =>
    availableActions(n, t, nur(id)).some((a) => a.enabled && !a.outage);
  const ausloeser = (t: Topology, id: string) =>
    t.nodes.find((n) => aktiv(n, t, id))?.id;
  const mitTokens = (start: Topology): Topology =>
    [
      "zeta-anmelden",
      "zeta-anmelden-hsmb",
      "popp-token-beantragen",
    ].reduce<Topology>(
      (t, id) => {
        const node = t.nodes.find((n) => n.id === ausloeser(t, id));
        const issues = catalog.actions.find((a) => a.id === id)?.issues;
        return node && issues ? issueToken(issues, node, t, catalog) : t;
      },
      {
        ...start,
        tokens: {
          kim: ["kis"],
          mails: [{ from: "pvs", to: "avs", rezept: true, fetched: true }],
        },
      },
    );
  const szenen: [string, Topology][] = [
    ["am Konnektor", mitTokens(full())],
    ["am TI-Gateway", mitTokens(amGateway())],
  ];
  const ablauf = (id: string, start: string, t: Topology) => {
    const flow = catalog.flows.find(
      (f) => f.id === catalog.actions.find((a) => a.id === id)?.flow,
    );
    const node = t.nodes.find((n) => n.id === start);
    if (!flow || !node) throw new Error(`Ablauf zu ${id} fehlt`);
    return bindFlow(flow, node, t, catalog);
  };
  /** Jedes Gerät und jede Verbindung auf dem Weg fehlt einmal und fällt einmal aus. */
  const stoerungen = (id: string, start: string, t: Topology) => {
    const weg = ablauf(id, start, t);
    const knoten = new Set(weg.flatMap((s) => s.nodes));
    const kanten = new Set(weg.flatMap((s) => s.edges));
    knoten.delete(start);
    return [
      ...[...knoten].flatMap((n): [string, Topology][] => [
        [n, without(t, n)],
        [n, faulty(t, n)],
      ]),
      ...[...kanten].flatMap((k): [string, Topology][] => [
        [k, { ...t, edges: t.edges.filter((e) => e.id !== k) }],
        [
          k,
          {
            ...t,
            edges: t.edges.map((e) => (e.id === k ? { ...e, fault: true } : e)),
          },
        ],
      ]),
    ];
  };

  it.each(catalog.actions.map((a) => a.id))(
    "%s ist gesperrt, sobald ein nötiges Gerät oder eine Verbindung fehlt oder ausfällt",
    (id) => {
      const moeglich = szenen.flatMap(([szene, t]) => {
        const start = ausloeser(t, id);
        return start ? [{ szene, t, start }] : [];
      });
      expect(moeglich).not.toEqual([]);
      const gescheitert = moeglich.flatMap(({ szene, t, start }) =>
        stoerungen(id, start, t).flatMap(([ort, gestoert]) => {
          const node = gestoert.nodes.find((n) => n.id === start) as Node;
          return aktiv(node, gestoert, id)
            ? ablauf(id, start, gestoert)
                .filter((s) => s.problem)
                .map((s) => `${szene}, ${ort}: ${s.label}`)
            : [];
        }),
      );
      expect(gescheitert).toEqual([]);
    },
  );

  it.each([
    [
      "eau-senden",
      "kim-kk",
      /^Zwischen KIM.* und Krankenkasse.* gibt es keinen Weg\.$/,
    ],
    [
      "kim-senden",
      "sw-kimcm",
      /^Zwischen .*KIM-Clientmodul.* gibt es keinen Weg\.$/,
    ],
    [
      "erezept-cardlink-einloesen",
      "cardlink-kon",
      /^Zwischen .*CardLink.* gibt es keinen Weg\.$/,
    ],
  ])("%s ohne Verbindung %s nennt die Geräte", (id, kante, grund) => {
    const t = full();
    const ohne = { ...t, edges: t.edges.filter((e) => e.id !== kante) };
    const start = ausloeser(t, id) as string;
    expect(state(ohne, start, id)).toMatchObject({
      enabled: false,
      disabledReason: expect.stringMatching(grund) as string,
    });
  });
});

describe("[#508] eGK am CardLink", () => {
  it.each([
    ["erezept-cardlink-einloesen", "avs"],
    ["cardlink-vsdm-pruefen", "cardlink"],
  ])("%s: nur die eGK am CardLink zählt", (id, trigger) => {
    const nurCardlink = drop(full(), "kt", "egk");
    expect(state(nurCardlink, trigger, id)).toMatchObject({ enabled: true });
    const nurTerminal = drop(full(), "cardlink", "egk");
    expect(state(nurTerminal, trigger, id)).toMatchObject({
      enabled: false,
      disabledReason: "Keine eGK am CardLink.",
    });
  });
});

describe("simulierter Ausfall (#652)", () => {
  it("die Aktion bleibt startbar und nennt das ausgefallene Gerät", () => {
    expect(state(faulty(full(), "kim"), "pflege", "kim-senden")).toMatchObject({
      enabled: true,
      outage: expect.any(String) as string,
    });
  });

  it("der Ablauf trägt die Störung am ersten Schritt, der das Gerät braucht", () => {
    const t = faulty(full(), "kim");
    const node = t.nodes.find((n) => n.id === "pflege") as Node;
    const flow = catalog.flows.find((f) => f.id === "kim") as NonNullable<
      (typeof catalog.flows)[number]
    >;
    const { steps, fault } = bindRun(flow, node, t, catalog);
    const at = steps.findIndex((s) => s.problem);
    expect(fault).toBe("kim");
    expect(at).toBeGreaterThan(0);
    expect(steps[at]?.problem).toMatchObject({
      kind: "ausgefallen",
      at: "kim",
    });
    expect(steps.slice(at + 1).some((s) => s.problem)).toBe(false);
  });

  it("fehlt zusätzlich ein Gerät, bleibt die Aktion gesperrt", () => {
    const t = without(faulty(full(), "kim"), "kimcm");
    expect(state(t, "pflege", "kim-senden")?.enabled).toBe(false);
  });

  it("ist der Auslöser selbst ausgefallen, bleibt die Aktion gesperrt", () => {
    const t = faulty(full(), "pflege");
    expect(state(t, "pflege", "kim-senden")?.enabled ?? false).toBe(false);
  });

  it("ein Ausfall abseits des Wegs markiert nichts", () => {
    expect(
      state(faulty(full(), "tim"), "pflege", "kim-senden")?.outage,
    ).toBeUndefined();
  });
});

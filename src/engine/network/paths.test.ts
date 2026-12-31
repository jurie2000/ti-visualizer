import { describe, expect, it } from "vitest";
import type { Node, Topology } from "../../schema";
import { resolvePath, terminalFor } from "./paths";
import { zugangOf } from "./systems";

// Kleiner Fixture-Katalog: nur, was die Pfadsuche liest (Kategorie, Fähigkeiten).
const dt = (id: string, category: string, capabilities: string[] = []) => ({
  id,
  abbr: id,
  name: id,
  category,
  placeable: true,
  icon: "box",
  capabilities,
  ports: [],
  source: ["arch"],
  status: "bestätigt" as const,
});
const catalog = {
  deviceTypes: [
    dt("pvs", "primary", ["netConfig:client"]),
    dt("timc", "primary"),
    dt("kt", "terminal", ["cardSlots", "netConfig:terminal"]),
    dt("mkt", "terminal", ["cardSlots"]),
    dt("cardlink", "terminal", ["nfcCard", "netConfig:terminal"]),
    dt("switch", "lan"),
    dt("router", "lan"),
    dt("kon", "network", ["zugang"]),
    dt("gateway", "network", ["zugang"]),
    dt("vpn", "network"),
    dt("internet", "network"),
    dt("zentral", "network"),
    dt("erp", "service"),
    dt("tim", "service"),
    dt("popp", "ti2"),
    dt("zeta", "ti2"),
    dt("vsdm2", "ti2"),
    dt("dns", "zentral"),
    dt("erpapp", "versicherte", ["nfcCard"]),
  ],
};

type N = [id: string, type: string, config?: Node["config"], fault?: boolean];
function topo(nodes: N[], edges: [string, string, boolean?][]): Topology {
  return {
    name: "t",
    description: "",
    simDate: "2026-11-01",
    zones: [],
    nodes: nodes.map(([id, type, config, fault]) => ({
      id,
      type,
      position: { x: 0, y: 0 },
      fault: fault ?? false,
      ...(config ? { config } : {}),
    })),
    edges: edges.map(([a, b, fault]) => ({
      id: `${a}-${b}`,
      ends: [
        { node: a, port: "p" },
        { node: b, port: "p" },
      ],
      fault: fault ?? false,
    })),
  };
}

// Praxis: pvs - switch - kon - router - internet - vpn - zentral - erp
const praxis = (): Topology =>
  topo(
    [
      ["pvs", "pvs"],
      ["sw", "switch"],
      ["kon", "kon"],
      ["rt", "router"],
      ["net", "internet"],
      ["vpn", "vpn"],
      ["zn", "zentral"],
      ["erp", "erp"],
    ],
    [
      ["pvs", "sw"],
      ["sw", "kon"],
      ["kon", "rt"],
      ["rt", "net"],
      ["net", "vpn"],
      ["vpn", "zn"],
      ["zn", "erp"],
    ],
  );

describe("TI-Gateway ohne VPN-Zugangsdienst (#241)", () => {
  const nodes: N[] = [
    ["pvs", "pvs"],
    ["kt", "kt"],
    ["sw", "switch"],
    ["rt", "router"],
    ["gw", "gateway"],
    ["zn", "zentral"],
    ["erp", "erp"],
  ];
  const links: [string, string][] = [
    ["pvs", "sw"],
    ["kt", "sw"],
    ["sw", "rt"],
    ["rt", "gw"],
    ["gw", "zn"],
    ["zn", "erp"],
  ];

  it("PC über Switch und Router zum Gateway und weiter zum Dienst", () => {
    const r = resolvePath(topo(nodes, links), "pvs", "erp", catalog);
    expect(r).toMatchObject({
      ok: true,
      nodes: ["pvs", "sw", "rt", "gw", "zn", "erp"],
      zugang: "gw",
    });
  });

  it("Gateway direkt am Dienst, Zentrales Netz optional", () => {
    const t = topo(
      nodes.filter((n) => n[0] !== "zn"),
      [...links.slice(0, 4), ["gw", "erp"]],
    );
    expect(resolvePath(t, "pvs", "erp", catalog).ok).toBe(true);
  });

  it("Kartenterminal erreicht sein Gateway über Switch und Router", () => {
    const r = resolvePath(topo(nodes, links), "kt", "gw", catalog);
    expect(r).toMatchObject({ ok: true, nodes: ["kt", "sw", "rt", "gw"] });
  });

  it("Konnektor ohne VPN-Zugangsdienst bleibt kein Weg", () => {
    const t = topo(
      nodes.map((n) => (n[0] === "gw" ? ["gw", "kon"] : n)),
      links,
    );
    expect(resolvePath(t, "pvs", "erp", catalog)).toEqual({
      ok: false,
      reason: "kein-weg",
    });
  });

  it("Alte Dateien: Gateway über VPN-Zugangsdienst erreicht weiter die TI", () => {
    const t = topo(
      [
        ...nodes.filter((n) => n[0] !== "zn"),
        ["vpn", "vpn"],
        ["zn", "zentral"],
      ],
      [...links.slice(0, 4), ["gw", "vpn"], ["vpn", "zn"], ["zn", "erp"]],
    );
    expect(resolvePath(t, "pvs", "erp", catalog)).toMatchObject({
      ok: true,
      nodes: ["pvs", "sw", "rt", "gw", "vpn", "zn", "erp"],
    });
  });

  it("Fehlerhaftes Gateway ist kein Weg", () => {
    const t = topo(
      nodes.map((n) =>
        n[0] === "gw" ? ["gw", "gateway", undefined, true] : n,
      ),
      links,
    );
    expect(resolvePath(t, "pvs", "erp", catalog).ok).toBe(false);
  });

  it("Gateway am Dienst vorbei über den Router ist kein Weg", () => {
    const t = topo(
      nodes,
      links.filter((l) => l[0] !== "gw"),
    );
    expect(resolvePath(t, "pvs", "erp", catalog).ok).toBe(false);
  });
});

describe("Pfadregel 6.0", () => {
  it("Rollenfolge Auslöser, LAN, Zugang, Router, Internet, VPN, Zentrales Netz, Dienst", () => {
    const r = resolvePath(praxis(), "pvs", "erp", catalog);
    expect(r).toMatchObject({
      ok: true,
      nodes: ["pvs", "sw", "kon", "rt", "net", "vpn", "zn", "erp"],
      zugang: "kon",
    });
    expect(r.ok && r.edges).toHaveLength(7);
  });

  it("Zentrales Netz ist optional: VPN direkt zum Dienst", () => {
    const t = topo(
      [
        ["pvs", "pvs"],
        ["kon", "kon"],
        ["vpn", "vpn"],
        ["erp", "erp"],
      ],
      [
        ["pvs", "kon"],
        ["kon", "vpn"],
        ["vpn", "erp"],
      ],
    );
    expect(resolvePath(t, "pvs", "erp", catalog).ok).toBe(true);
  });

  it("Weg am Zugang vorbei ist kein TI-Pfad", () => {
    const t = topo(
      [
        ["pvs", "pvs"],
        ["rt", "router"],
        ["net", "internet"],
        ["vpn", "vpn"],
        ["erp", "erp"],
      ],
      [
        ["pvs", "rt"],
        ["rt", "net"],
        ["net", "vpn"],
        ["vpn", "erp"],
      ],
    );
    expect(resolvePath(t, "pvs", "erp", catalog)).toEqual({
      ok: false,
      reason: "kein-weg",
    });
  });

  it("Weg am VPN-Zugangsdienst vorbei ist kein TI-Pfad", () => {
    const t = topo(
      [
        ["pvs", "pvs"],
        ["kon", "kon"],
        ["net", "internet"],
        ["erp", "erp"],
      ],
      [
        ["pvs", "kon"],
        ["kon", "net"],
        ["net", "erp"],
      ],
    );
    expect(resolvePath(t, "pvs", "erp", catalog).ok).toBe(false);
  });

  it("Zugang selbst ist als Ziel erreichbar", () => {
    expect(resolvePath(praxis(), "pvs", "kon", catalog)).toMatchObject({
      ok: true,
      nodes: ["pvs", "sw", "kon"],
    });
  });

  it("Dienste sind keine Durchgangsknoten", () => {
    const t = praxis();
    t.nodes.push({
      id: "dns",
      type: "dns",
      position: { x: 0, y: 0 },
      fault: false,
    });
    t.edges.push({
      id: "erp-dns",
      ends: [
        { node: "erp", port: "p" },
        { node: "dns", port: "p" },
      ],
      fault: false,
    });
    expect(resolvePath(t, "pvs", "dns", catalog).ok).toBe(false);
  });

  it("Ausgefallenes Gerät unterbricht den Pfad und wird genannt", () => {
    const t = praxis();
    (t.nodes.find((n) => n.id === "kon") as Node).fault = true;
    expect(resolvePath(t, "pvs", "erp", catalog)).toMatchObject({
      ok: false,
      reason: "ausgefallen",
      at: "kon",
    });
  });

  it("Getrennte Kante unterbricht den Pfad und wird genannt", () => {
    const t = praxis();
    (t.edges.find((e) => e.id === "rt-net") as Topology["edges"][0]).fault =
      true;
    expect(resolvePath(t, "pvs", "erp", catalog)).toMatchObject({
      ok: false,
      reason: "ausgefallen",
      at: "rt-net",
    });
  });

  it("Ausgefallener Auslöser findet keinen Pfad und wird genannt", () => {
    const t = praxis();
    (t.nodes.find((n) => n.id === "pvs") as Node).fault = true;
    expect(resolvePath(t, "pvs", "erp", catalog)).toMatchObject({
      ok: false,
      reason: "ausgefallen",
      at: "pvs",
    });
  });

  it("Bei mehreren Ausfällen nennt at das erste Element entlang des Weges", () => {
    const t = praxis();
    (t.nodes.find((n) => n.id === "vpn") as Node).fault = true;
    (t.edges.find((e) => e.id === "pvs-sw") as Topology["edges"][0]).fault =
      true;
    expect(resolvePath(t, "pvs", "erp", catalog)).toMatchObject({
      reason: "ausgefallen",
      at: "pvs-sw",
    });
  });

  it("Unbekannter Knoten und gleicher Auslöser und Ziel liefern keinen Weg", () => {
    expect(resolvePath(praxis(), "x", "erp", catalog).ok).toBe(false);
    expect(resolvePath(praxis(), "pvs", "pvs", catalog).ok).toBe(false);
  });
});

describe("Internet-Wege 6.0", () => {
  const app = () =>
    topo(
      [
        ["app", "erpapp"],
        ["net", "internet"],
        ["erp", "erp"],
      ],
      [
        ["app", "net"],
        ["net", "erp"],
      ],
    );

  it("Versicherten-App erreicht den Dienst über das Internet", () => {
    expect(resolvePath(app(), "app", "erp", catalog).ok).toBe(true);
  });

  it("TI-Messenger-Client erreicht den Messenger-Dienst über Router und Internet", () => {
    const t = topo(
      [
        ["c", "timc"],
        ["rt", "router"],
        ["net", "internet"],
        ["tim", "tim"],
      ],
      [
        ["c", "rt"],
        ["rt", "net"],
        ["net", "tim"],
      ],
    );
    expect(resolvePath(t, "c", "tim", catalog).ok).toBe(true);
  });

  it("CardLink erreicht den Zugang über das Internet", () => {
    const t = topo(
      [
        ["cl", "cardlink"],
        ["net", "internet"],
        ["rt", "router"],
        ["kon", "kon"],
      ],
      [
        ["cl", "net"],
        ["net", "rt"],
        ["rt", "kon"],
      ],
    );
    expect(resolvePath(t, "cl", "kon", catalog).ok).toBe(true);
  });

  it("PoPP ist über Router und Internet erreichbar, auch ohne Zugang", () => {
    const t = topo(
      [
        ["pvs", "pvs"],
        ["rt", "router"],
        ["net", "internet"],
        ["popp", "popp"],
      ],
      [
        ["pvs", "rt"],
        ["rt", "net"],
        ["net", "popp"],
      ],
    );
    expect(resolvePath(t, "pvs", "popp", catalog).ok).toBe(true);
  });

  it("[#338] Einrichtungen erreichen den IDP nicht über das Internet, die E-Rezept-App schon", () => {
    const t = topo(
      [
        ["pvs", "pvs"],
        ["rt", "router"],
        ["net", "internet"],
        ["idp", "idp"],
      ],
      [
        ["pvs", "rt"],
        ["rt", "net"],
        ["net", "idp"],
      ],
    );
    expect(resolvePath(t, "pvs", "idp", catalog).ok).toBe(false);
    const app = topo(
      [
        ["app", "erpapp"],
        ["net", "internet"],
        ["idp", "idp"],
      ],
      [
        ["app", "net"],
        ["net", "idp"],
      ],
    );
    expect(resolvePath(app, "app", "idp", catalog).ok).toBe(true);
  });

  it("PoPP ist auch hinter dem Zugang über Router und Internet erreichbar", () => {
    const t = topo(
      [
        ["pvs", "pvs"],
        ["kon", "kon"],
        ["net", "internet"],
        ["popp", "popp"],
      ],
      [
        ["pvs", "kon"],
        ["kon", "net"],
        ["net", "popp"],
      ],
    );
    expect(resolvePath(t, "pvs", "popp", catalog).ok).toBe(true);
  });

  it("Internet-Gerät im LAN ohne Internet-Strecke hat keinen Weg (pvs - sw - popp)", () => {
    const t = topo(
      [
        ["pvs", "pvs"],
        ["sw", "switch"],
        ["popp", "popp"],
      ],
      [
        ["pvs", "sw"],
        ["sw", "popp"],
      ],
    );
    expect(resolvePath(t, "pvs", "popp", catalog).ok).toBe(false);
  });

  it("Direkte Kante der App zum Dienst gilt (Vereinfachung 4.2)", () => {
    const t = topo(
      [
        ["app", "erpapp"],
        ["erp", "erp"],
      ],
      [["app", "erp"]],
    );
    expect(resolvePath(t, "app", "erp", catalog).ok).toBe(true);
  });

  it("TI-Messenger-Client erreicht über das Internet keinen anderen Dienst", () => {
    const t = topo(
      [
        ["c", "timc"],
        ["net", "internet"],
        ["erp", "erp"],
      ],
      [
        ["c", "net"],
        ["net", "erp"],
      ],
    );
    expect(resolvePath(t, "c", "erp", catalog).ok).toBe(false);
  });

  it("CardLink erreicht nur den gepairten Zugang", () => {
    const t = topo(
      [
        ["cl", "cardlink", { pairedWith: "kon2" }],
        ["net", "internet"],
        ["kon1", "kon"],
        ["kon2", "kon"],
      ],
      [
        ["cl", "net"],
        ["net", "kon1"],
        ["net", "kon2"],
      ],
    );
    expect(resolvePath(t, "cl", "kon1", catalog).ok).toBe(false);
    expect(resolvePath(t, "cl", "kon2", catalog).ok).toBe(true);
  });

  it("Andere Dienste sind über das Internet allein nicht erreichbar", () => {
    const t = topo(
      [
        ["pvs", "pvs"],
        ["rt", "router"],
        ["net", "internet"],
        ["erp", "erp"],
      ],
      [
        ["pvs", "rt"],
        ["rt", "net"],
        ["net", "erp"],
      ],
    );
    expect(resolvePath(t, "pvs", "erp", catalog).ok).toBe(false);
  });

  it("Internet-Weg der App führt nicht durch Zugang oder VPN", () => {
    const t = topo(
      [
        ["app", "erpapp"],
        ["vpn", "vpn"],
        ["erp", "erp"],
      ],
      [
        ["app", "vpn"],
        ["vpn", "erp"],
      ],
    );
    expect(resolvePath(t, "app", "erp", catalog).ok).toBe(false);
  });
});

describe("Terminal und Zugang 6.0", () => {
  // zwei Zugänge im Netz, ein KT, gepairt mit kon2
  const zwei = (pairedWith?: string, extra: N[] = []) =>
    topo(
      [
        ["pvs", "pvs", { workplace: "AP-1" }],
        ["sw", "switch"],
        ["kon1", "kon"],
        ["kon2", "kon"],
        [
          "kt",
          "kt",
          { workplace: "AP-1", ...(pairedWith ? { pairedWith } : {}) },
        ],
        ...extra,
      ],
      [
        ["pvs", "sw"],
        ["sw", "kon1"],
        ["sw", "kon2"],
        ["sw", "kt"],
      ],
    );

  it("zwei Zugänge im Netz, KT gehört zum gepairten", () => {
    const t = zwei("kon2");
    expect(zugangOf(t, "kt", catalog)).toBe("kon2");
    const r = resolvePath(t, "pvs", "kt", catalog, "local");
    expect(r).toMatchObject({ ok: true, zugang: "kon2" });
    expect(r.ok && r.nodes).not.toContain("kon1");
  });

  it("Bei direkter Verbindung gehört das KT zum verbundenen Zugang", () => {
    const t = topo(
      [
        ["pvs", "pvs"],
        ["kon1", "kon"],
        ["kon2", "kon"],
        ["kt", "kt"],
      ],
      [
        ["pvs", "kon1"],
        ["pvs", "kon2"],
        ["kon1", "kt"],
      ],
    );
    expect(zugangOf(t, "kt", catalog)).toBe("kon1");
    expect(resolvePath(t, "pvs", "kt", catalog, "local")).toMatchObject({
      ok: true,
      nodes: ["pvs", "kon1", "kt"],
    });
  });

  it("KT am Switch ohne Pairing gehört zum einzigen Zugang im Netz", () => {
    const t = topo(
      [
        ["pvs", "pvs"],
        ["sw", "switch"],
        ["kon", "kon"],
        ["kt", "kt"],
      ],
      [
        ["pvs", "sw"],
        ["sw", "kon"],
        ["sw", "kt"],
      ],
    );
    expect(zugangOf(t, "kt", catalog)).toBe("kon");
    expect(resolvePath(t, "pvs", "kt", catalog, "local").ok).toBe(true);
  });

  it("KT ohne Pairing und ohne direkten Zugang bei zwei Zugängen gehört zu keinem", () => {
    const t = zwei();
    expect(zugangOf(t, "kt", catalog)).toBeUndefined();
    expect(resolvePath(t, "pvs", "kt", catalog, "local").ok).toBe(false);
  });

  it("Pairing mit einem Nicht-Zugang zählt nicht", () => {
    expect(zugangOf(zwei("sw"), "kt", catalog)).toBeUndefined();
  });

  it("local-Pfad (NFDM/eMP) führt über den Zugang bis zum Terminal, ohne VPN und Dienst", () => {
    const r = resolvePath(zwei("kon1"), "pvs", "kt", catalog, "local");
    expect(r).toMatchObject({
      ok: true,
      nodes: ["pvs", "sw", "kon1", "sw", "kt"],
    });
  });

  it("local-Pfad am Zugang vorbei zählt nicht", () => {
    const t = topo(
      [
        ["pvs", "pvs"],
        ["sw", "switch"],
        ["kon", "kon"],
        ["kt", "kt", { pairedWith: "kon" }],
      ],
      [
        ["pvs", "sw"],
        ["sw", "kt"],
        ["sw", "kon"],
        ["kon", "kt"],
      ],
    );
    // kt hängt am sw und am kon: der Weg führt über kon, nicht direkt über sw
    const r = resolvePath(t, "pvs", "kt", catalog, "local");
    expect(r.ok && r.nodes).toContain("kon");
    const ohne = topo(
      [
        ["pvs", "pvs"],
        ["sw", "switch"],
        ["kon", "kon"],
        ["kt", "kt", { pairedWith: "kon" }],
      ],
      [
        ["pvs", "sw"],
        ["sw", "kt"],
      ],
    );
    expect(resolvePath(ohne, "pvs", "kt", catalog, "local").ok).toBe(false);
  });

  it("TI-Pfad eines KT läuft nur über seinen gepairten Zugang", () => {
    const t = zwei("kon2", [
      ["vpn", "vpn"],
      ["erp", "erp"],
    ]);
    const edge = (a: string, b: string) => ({
      id: `${a}-${b}`,
      ends: [
        { node: a, port: "p" },
        { node: b, port: "p" },
      ] as Topology["edges"][0]["ends"],
      fault: false,
    });
    t.edges.push(edge("kon1", "vpn"), edge("kon2", "vpn"), edge("vpn", "erp"));
    const r = resolvePath(t, "kt", "erp", catalog);
    expect(r.ok && r.nodes).toContain("kon2");
    expect(r.ok && r.nodes).not.toContain("kon1");
    (t.nodes.find((n) => n.id === "kon2") as Node).fault = true;
    expect(resolvePath(t, "kt", "erp", catalog).ok).toBe(false);
  });

  it("Zugang als Auslöser hat einen Weg zum VPN-Zugangsdienst", () => {
    const t = topo(
      [
        ["pvs", "pvs"],
        ["kon", "kon"],
        ["vpn", "vpn"],
      ],
      [
        ["pvs", "kon"],
        ["kon", "vpn"],
      ],
    );
    expect(resolvePath(t, "kon", "vpn", catalog)).toMatchObject({
      ok: true,
      nodes: ["kon", "vpn"],
      zugang: "kon",
    });
  });

  it("Mehrere Terminals: es zählt das mit dem Arbeitsplatz des Auslösers", () => {
    const t = zwei("kon1", [
      ["kt2", "kt", { workplace: "AP-2", pairedWith: "kon1" }],
    ]);
    t.edges.push({
      id: "sw-kt2",
      ends: [
        { node: "sw", port: "p" },
        { node: "kt2", port: "p" },
      ],
      fault: false,
    });
    expect(terminalFor(t, "pvs", catalog)).toEqual({
      status: "one",
      terminal: "kt",
    });
  });

  it("Zugeordnetes Terminal nicht erreichbar: kein Ausweichen auf fremde Arbeitsplätze", () => {
    const t = zwei("kon1", [
      ["kt2", "kt", { workplace: "AP-2", pairedWith: "kon1" }],
    ]);
    (t.nodes.find((n) => n.id === "kt") as Node).fault = true;
    t.edges.push({
      id: "sw-kt2",
      ends: [
        { node: "sw", port: "p" },
        { node: "kt2", port: "p" },
      ],
      fault: false,
    });
    expect(terminalFor(t, "pvs", catalog)).toEqual({ status: "none" });
  });

  it("Ein Terminal mit mehreren Arbeitsplätzen gilt für jeden davon (#519)", () => {
    const t = zwei("kon1", [["kt2", "kt", { pairedWith: "kon1" }]]);
    (t.nodes.find((n) => n.id === "pvs") as Node).config = {
      workplace: "AP-2",
    };
    (t.nodes.find((n) => n.id === "kt2") as Node).config = {
      pairedWith: "kon1",
      workplace: ["AP-1", "AP-2"],
    };
    t.edges.push({
      id: "sw-kt2",
      ends: [
        { node: "sw", port: "p" },
        { node: "kt2", port: "p" },
      ],
      fault: false,
    });
    expect(terminalFor(t, "pvs", catalog)).toEqual({
      status: "one",
      terminal: "kt2",
    });
  });

  it("Mehrere Terminals ohne Zuordnung: die App fragt", () => {
    const t = zwei("kon1", [["kt2", "kt", { pairedWith: "kon1" }]]);
    (t.nodes.find((n) => n.id === "pvs") as Node).config = {};
    t.edges.push({
      id: "sw-kt2",
      ends: [
        { node: "sw", port: "p" },
        { node: "kt2", port: "p" },
      ],
      fault: false,
    });
    expect(terminalFor(t, "pvs", catalog)).toEqual({
      status: "choose",
      candidates: ["kt", "kt2"],
    });
  });

  it("Kein erreichbares Terminal liefert none (mobiles KT ohne Zugang zählt nicht)", () => {
    const t = topo(
      [
        ["pvs", "pvs"],
        ["m", "mkt"],
      ],
      [["pvs", "m"]],
    );
    expect(terminalFor(t, "pvs", catalog)).toEqual({ status: "none" });
  });

  describe("TI 2.0: ZETA Guard (#203)", () => {
    const nodes: N[] = [
      ["pvs", "pvs"],
      ["rt", "router"],
      ["net", "internet"],
      ["z", "zeta"],
      ["v", "vsdm2"],
    ];
    const kette: [string, string][] = [
      ["rt", "net"],
      ["net", "z"],
      ["z", "v"],
    ];

    it("Zugang → Router → Internet → ZETA → VSDM 2.0 ist ein TI-Pfad", () => {
      const t = topo(
        [...nodes, ["kon", "kon"]],
        [["pvs", "kon"], ["kon", "rt"], ...kette],
      );
      const r = resolvePath(t, "pvs", "v", catalog);
      expect(r).toMatchObject({
        ok: true,
        nodes: ["pvs", "kon", "rt", "net", "z", "v"],
        zugang: "kon",
      });
    });

    it("ohne Zugang führt der Weg über Router und Internet zu ZETA, PoPP und VSDM 2.0 (#215)", () => {
      const t = topo(
        [...nodes, ["p", "popp"]],
        [["pvs", "rt"], ...kette, ["net", "p"]],
      );
      expect(resolvePath(t, "pvs", "v", catalog)).toMatchObject({
        ok: true,
        nodes: ["pvs", "rt", "net", "z", "v"],
      });
      expect(resolvePath(t, "pvs", "z", catalog).ok).toBe(true);
      expect(resolvePath(t, "pvs", "p", catalog).ok).toBe(true);
    });

    it("ohne Zugang erreicht ein Primärsystem keine TI-1.0-Dienste (#215)", () => {
      const t = topo(
        [
          ["pvs", "pvs"],
          ["rt", "router"],
          ["net", "internet"],
          ["vpn", "vpn"],
          ["zn", "zentral"],
          ["erp", "erp"],
        ],
        [
          ["pvs", "rt"],
          ["rt", "net"],
          ["net", "vpn"],
          ["vpn", "zn"],
          ["zn", "erp"],
        ],
      );
      expect(resolvePath(t, "pvs", "erp", catalog).ok).toBe(false);
    });

    it("ein Internet-Auslöser erreicht ZETA weiterhin nicht (#215)", () => {
      const t = topo(
        [
          ["app", "epaapp"],
          ["net", "internet"],
          ["z", "zeta"],
        ],
        [
          ["app", "net"],
          ["net", "z"],
        ],
      );
      expect(resolvePath(t, "app", "z", catalog).ok).toBe(false);
    });

    it("ohne Zugang gibt es keinen Weg zum Kartenterminal, auch nicht im selben LAN (#274)", () => {
      const t = topo(
        [
          ["pvs", "pvs"],
          ["sw", "switch"],
          ["kt", "kt"],
          ["mkt", "mkt"],
          ["rt", "router"],
        ],
        [
          ["pvs", "sw"],
          ["sw", "kt"],
          ["sw", "mkt"],
          ["sw", "rt"],
        ],
      );
      for (const kind of ["ti", "local", "lan"] as const) {
        expect(resolvePath(t, "pvs", "kt", catalog, kind).ok, kind).toBe(false);
        expect(resolvePath(t, "kt", "pvs", catalog, kind).ok, kind).toBe(false);
      }
      expect(terminalFor(t, "pvs", catalog)).toEqual({ status: "none" });
    });

    it("VSDM 2.0 ohne ZETA Guard auf dem Weg ist nicht erreichbar", () => {
      const t = topo(
        [...nodes, ["kon", "kon"]],
        [
          ["pvs", "kon"],
          ["kon", "rt"],
          ["rt", "net"],
          ["net", "v"],
        ],
      );
      expect(resolvePath(t, "pvs", "v", catalog).ok).toBe(false);
    });

    it("ein Internet-Auslöser ohne Zugang erreicht ZETA und VSDM 2.0 nicht", () => {
      const t = topo(
        [["app", "erpapp"], ...nodes.slice(2)],
        [
          ["app", "net"],
          ["net", "z"],
          ["z", "v"],
        ],
      );
      expect(resolvePath(t, "app", "v", catalog).ok).toBe(false);
      expect(resolvePath(t, "app", "z", catalog).ok).toBe(false);
    });
  });
});

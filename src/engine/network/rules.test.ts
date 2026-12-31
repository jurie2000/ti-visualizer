import { describe, expect, it } from "vitest";
import {
  loadCatalog,
  type Catalog,
  type Selector,
  type Topology,
} from "../../schema";
import { MESSAGES, autoPorts, isWlan, validateConnection } from "./rules";

const catalog = loadCatalog();

const node = (id: string, type: string) => ({
  id,
  type,
  fault: false,
  position: { x: 0, y: 0 },
});
type Link = [edge: string, a: string, pa: string, b: string, pb: string];
const topo = (nodes: [string, string][], links: Link[] = []): Topology => ({
  name: "t",
  description: "",
  simDate: "2026-11-01",
  nodes: nodes.map(([id, type]) => node(id, type)),
  edges: links.map(([id, a, pa, b, pb]) => ({
    id,
    ends: [
      { node: a, port: pa },
      { node: b, port: pb },
    ],
    fault: false,
  })),
  zones: [],
});
const check = (t: Topology, a: string, b: string, c: Catalog = catalog) =>
  validateConnection(t, a, undefined, b, undefined, c);
const pair = (x: string, y: string) =>
  topo([
    ["x", x],
    ["y", y],
  ]);
const msg = (id: string) =>
  [
    ...catalog.baseChecks,
    ...catalog.reasonRules,
    ...catalog.exclusionRules,
  ].find((r) => r.id === id) as { message: string };

const placeable = catalog.deviceTypes.filter((t) => t.placeable);
const members = (s: Selector) =>
  new Set(
    "types" in s
      ? s.types
      : placeable
          .filter((t) => t.capabilities.includes(s.capability))
          .map((t) => t.id),
  );
const covers = (a: Selector, b: Selector, x: string, y: string) =>
  (members(a).has(x) && members(b).has(y)) ||
  (members(a).has(y) && members(b).has(x));

describe("Regel-Engine: Grundprüfungen und Ausschlüsse (T-105)", () => {
  it("[G-1] ein Gerät lässt sich nicht mit sich selbst verbinden", () => {
    const t = topo([["p", "pvs"]]);
    expect(check(t, "p", "p")).toEqual({
      ok: false,
      reason: msg("G-1").message,
      ruleId: "G-1",
    });
  });

  it("[G-2] zwei Geräte lassen sich nur einmal verbinden", () => {
    const t = topo(
      [
        ["p", "pvs"],
        ["s", "switch"],
      ],
      [["e1", "p", "eth0", "s", "p1"]],
    );
    const r = check(t, "s", "p");
    expect(r).toMatchObject({ ok: false, ruleId: "G-2" });
    expect(r.reason).toBe(msg("G-2").message);
  });

  it("[G-3] ohne freien verträglichen Anschluss nennt die Meldung das Gerät", () => {
    const t = topo(
      [
        ["p", "pc"],
        ["s", "switch"],
        ["r", "router"],
      ],
      [["e1", "p", "eth0", "s", "p1"]],
    );
    const r = check(t, "p", "r");
    expect(r).toMatchObject({ ok: false, ruleId: "G-3" });
    expect(r.reason).toBe(
      msg("G-3").message.replace(
        "‹Gerät›",
        catalog.deviceTypes.find((d) => d.id === "pc")?.name ?? "",
      ),
    );
  });

  it("[G-3] Router mit belegten LAN-Anschlüssen bleibt für ein KT nur der WAN-Anschluss: abgelehnt", () => {
    const sw = (i: number): [string, string] => [`s${String(i)}`, "switch"];
    const t = topo(
      [["k", "kt"], ["r", "router"], sw(1), sw(2), sw(3), sw(4)],
      [1, 2, 3, 4].map((i): Link => {
        const n = String(i);
        return [`e${n}`, "r", `lan${n}`, `s${n}`, "p1"];
      }),
    );
    const r = check(t, "k", "r");
    expect(r).toMatchObject({ ok: false, ruleId: "G-3" });
    expect(r.reason).toContain("Router");
  });

  it("[G-3] ein genannter Anschluss muss existieren, frei und verträglich sein", () => {
    const t = topo(
      [
        ["p", "pc"],
        ["s", "switch"],
        ["q", "pc"],
      ],
      [["e1", "s", "p1", "q", "eth0"]],
    );
    const go = (pa?: string, pb?: string) =>
      validateConnection(t, "p", pa, "s", pb, catalog);
    expect(go("eth0", "p2").ok).toBe(true);
    expect(go("nix", "p2").reason).toBe(MESSAGES.noPort);
    expect(go("eth0", "nix").reason).toBe(MESSAGES.noPort);
    expect(go("eth0", "p1")).toMatchObject({ ok: false, ruleId: "G-3" });
    expect(go("usb0", "p2")).toMatchObject({ ok: false, ruleId: "G-3" });
  });

  it("[K-13] Standardkartenleser hängt per USB am PC, nicht am Switch oder Konnektor (#283)", () => {
    const t = topo([
      ["l", "leser"],
      ["p", "pc"],
      ["s", "switch"],
      ["k", "kon"],
    ]);
    expect(check(t, "l", "p").ok).toBe(true);
    expect(check(t, "l", "s").ok).toBe(false);
    expect(check(t, "l", "k").ok).toBe(false);
  });

  it("[G-3] Anschlüsse mit „mehrfach“ bleiben trotz Kante frei", () => {
    const t = topo(
      [
        ["p", "pvs"],
        ["k", "kon"],
        ["q", "kis"],
      ],
      [["e1", "q", "eth0", "k", "lan"]],
    );
    expect(check(t, "p", "k").ok).toBe(true);
  });

  it("[G-4] ein Kartenterminal arbeitet nur mit einem Zugang zusammen", () => {
    const t = topo(
      [
        ["kt", "kt"],
        ["k1", "kon"],
        ["k2", "kon"],
        ["pv", "pvs"],
      ],
      [["e1", "kt", "lan0", "k1", "lan"]],
    );
    const r = check(t, "kt", "k2");
    expect(r).toMatchObject({ ok: false, ruleId: "G-4" });
    expect(r.reason).toBe(msg("G-4").message);
    // ein Nachbar, der kein Zugang ist, löst G-4 nicht aus (hier fehlt nur der Anschluss)
    const t2 = topo(
      [
        ["kt", "kt"],
        ["s", "switch"],
        ["k2", "kon"],
      ],
      [["e1", "kt", "lan0", "s", "p1"]],
    );
    expect(check(t2, "kt", "k2").ruleId).toBe("G-3");
    expect(check(t, "kt", "k1").ruleId).toBe("G-2");
    expect(check(t, "pv", "k2").ok).toBe(true);
  });

  it("[X-1] mehrstufig: Switch–Switch–Konnektor, Gateway am Ende", () => {
    const t = topo(
      [
        ["k", "kon"],
        ["g", "gateway"],
        ["s1", "switch"],
        ["s2", "switch"],
      ],
      [
        ["e1", "s1", "p1", "s2", "p1"],
        ["e2", "s2", "p2", "k", "lan"],
      ],
    );
    expect(check(t, "s1", "g").ruleId).toBe("X-1");
  });

  it("[X-1] Konnektor und TI-Gateway nicht im selben System", () => {
    const t = topo(
      [
        ["k", "kon"],
        ["g", "gateway"],
        ["s", "switch"],
        ["s2", "switch"],
      ],
      [["e1", "s", "p1", "k", "lan"]],
    );
    // Gateway an den Switch der Konnektor-Praxis
    expect(check(t, "g", "s")).toEqual({
      ok: false,
      reason: msg("X-1").message,
      ruleId: "X-1",
    });
    // Switch an Switch zweier Systeme
    const zwei = topo(
      [
        ["k", "kon"],
        ["g", "gateway"],
        ["s", "switch"],
        ["s2", "switch"],
      ],
      [
        ["e1", "s", "p1", "k", "lan"],
        ["e2", "s2", "p1", "g", "lan"],
      ],
    );
    expect(check(zwei, "s", "s2").ruleId).toBe("X-1");
    // Konnektor an den Switch des Gateways; ein freier Switch bleibt erlaubt
    expect(check(zwei, "s2", "k").ruleId).toBe("X-1");
    expect(check(t, "s2", "g").ok).toBe(true);
    // direkt: Begründungsregel V-10
    expect(
      check(
        topo([
          ["k", "kon"],
          ["g", "gateway"],
        ]),
        "k",
        "g",
      ).ruleId,
    ).toBe("V-10");
    // ohne Gegenstück bleibt der Konnektor verbindbar
    expect(
      check(
        topo([
          ["k", "kon"],
          ["p", "pvs"],
        ]),
        "p",
        "k",
      ).ok,
    ).toBe(true);
  });

  it("unbekannte Geräte werden abgelehnt", () => {
    const t = topo([["p", "pvs"]]);
    expect(check(t, "p", "nix").reason).toBe(MESSAGES.notFound);
    expect(check(t, "nix", "p").reason).toBe(MESSAGES.notFound);
  });
});

describe("Regel-Engine: Begründungsregeln (T-105)", () => {
  const rejected = (id: string, a: string, b: string) => {
    for (const [x, y] of [
      [a, b],
      [b, a],
    ] as const) {
      expect(check(pair(x, y), "x", "y")).toEqual({
        ok: false,
        reason: msg(id).message,
        ruleId: id,
      });
    }
  };

  it("[V-4] pvs an vsdm wird mit der Regelmeldung abgelehnt", () => {
    rejected("V-4", "pvs", "vsdm");
  });

  it("[V-5] kt an erp wird mit der Regelmeldung abgelehnt", () => {
    rejected("V-5", "kt", "erp");
  });

  it("[V-6] pvs an kis wird mit der Regelmeldung abgelehnt", () => {
    rejected("V-6", "pvs", "kis");
  });

  it("[V-7] switch an erp wird mit der Regelmeldung abgelehnt", () => {
    rejected("V-7", "switch", "erp");
  });

  it("[V-8] switch an internet wird mit der Regelmeldung abgelehnt", () => {
    rejected("V-8", "switch", "internet");
  });

  it.each(["pvs", "pc", "kt", "mkt", "switch", "router", "fw"])(
    "[V-21] %s direkt an ZETA, PoPP oder VSDM 2.0 wird mit der Regelmeldung abgelehnt",
    (local) => {
      for (const svc of ["zeta", "popp", "vsdm2"]) rejected("V-21", local, svc);
    },
  );

  it.each(["pvs", "mobil", "switch", "router"])(
    "[V-22] %s direkt an TI-Messenger oder sektoralen IDP verweist auf das Internet",
    (local) => {
      for (const svc of ["tim", "idpsek"]) rejected("V-22", local, svc);
    },
  );

  it("[V-9] erp an kim wird mit der Regelmeldung abgelehnt", () => {
    rejected("V-9", "erp", "kim");
  });

  it("[V-10] kon an gateway wird mit der Regelmeldung abgelehnt", () => {
    rejected("V-10", "kon", "gateway");
  });

  it("[V-12] pvs an vpn wird mit der Regelmeldung abgelehnt", () => {
    rejected("V-12", "pvs", "vpn");
  });

  it("[V-14] mkt an switch wird mit der Regelmeldung abgelehnt", () => {
    rejected("V-14", "mkt", "switch");
  });

  it("[V-15] erpapp an pvs wird mit der Regelmeldung abgelehnt", () => {
    rejected("V-15", "erpapp", "pvs");
  });

  it("[V-16] dns an switch wird mit der Regelmeldung abgelehnt", () => {
    rejected("V-16", "dns", "switch");
  });

  it("[V-17] kon an kon wird mit der Regelmeldung abgelehnt", () => {
    rejected("V-17", "kon", "kon");
  });

  it("[V-18] kt an mkt wird mit der Regelmeldung abgelehnt", () => {
    rejected("V-18", "kt", "mkt");
    rejected("V-18", "leser", "kt");
  });

  it("[V-19] tim an vpn wird mit der Regelmeldung abgelehnt", () => {
    rejected("V-19", "tim", "vpn");
  });

  it("[V-20] router an router wird mit der Regelmeldung abgelehnt", () => {
    rejected("V-20", "router", "router");
  });

  it("[V-6] die erlaubten Primärsystem-Paare sind ausgenommen", () => {
    expect(check(pair("pc", "kis"), "x", "y").ok).toBe(true);
    expect(check(pair("lis", "kis"), "x", "y").ok).toBe(true);
    expect(check(pair("tab", "kis"), "x", "y").ruleId).toBe("V-6");
  });

  it("[V-17] Konnektor an Gateway gehört zu V-10, nicht zu V-17", () => {
    expect(check(pair("kon", "gateway"), "x", "y").ruleId).toBe("V-10");
  });

  it("ohne Begründungsregel nennt die Meldung beide Geräte, keine Partnerliste", () => {
    const r = check(pair("kk", "pvs"), "x", "y");
    const name = (id: string) =>
      catalog.deviceTypes.find((t) => t.id === id)?.name ?? "";
    expect(r.ok).toBe(false);
    expect(r.ruleId).toBeUndefined();
    expect(r.reason).toBe(
      `Diese Verbindung gibt es in der TI nicht: ${name("kk")} und ${name("pvs")} werden nicht direkt verbunden.`,
    );
    expect(r.reason).not.toContain("kann verbunden werden mit");
  });
});

describe("Regel-Engine: Erlaubnisliste (T-105)", () => {
  const allowed = catalog.connectionRules.flatMap((rule) =>
    placeable.flatMap((x) =>
      placeable
        .filter((y) => members(rule.a).has(x.id) && members(rule.b).has(y.id))
        .map((y) => ({ rule: rule.id, x: x.id, y: y.id })),
    ),
  );

  it.each(allowed)(
    "[$rule] $x – $y ist gültig, in beide Richtungen",
    ({ x, y }) => {
      for (const [p, q] of [
        [x, y],
        [y, x],
      ] as const) {
        const r = check(pair(p, q), "x", "y");
        expect(r.ok, r.reason).toBe(true);
        expect(r.reason).toBeUndefined();
        const rule = catalog.connectionRules.find((c) => c.id === r.ruleId);
        expect(rule && covers(rule.a, rule.b, x, y)).toBe(true);
      }
    },
  );

  it("Konsistenz: keine Begründungsregel erfasst ein erlaubtes Paar", () => {
    for (const x of placeable)
      for (const y of placeable) {
        const ok = catalog.connectionRules.some((r) =>
          covers(r.a, r.b, x.id, y.id),
        );
        if (!ok) continue;
        for (const r of catalog.reasonRules) {
          const hit =
            covers(r.a, r.b, x.id, y.id) &&
            !r.except?.some((e) => covers(e.a, e.b, x.id, y.id));
          expect(hit, `${r.id}: ${x.id}/${y.id}`).toBe(false);
        }
      }
  });

  it("Ungerichtet (D15): beide Richtungen liefern dasselbe Ergebnis", () => {
    for (const x of placeable)
      for (const y of placeable) {
        const fwd = check(pair(x.id, y.id), "x", "y");
        const back = check(pair(y.id, x.id), "y", "x");
        expect(fwd).toEqual(back);
      }
  });

  it("Switch–Firewall steht doppelt: es gilt die Regel mit dem stärkeren Status", () => {
    const sw = catalog.connectionRules.find((r) => r.id === "erl-switch-lan");
    const fw = catalog.connectionRules.find((r) => r.id === "erl-fw-lan");
    expect([sw?.status, fw?.status]).toEqual(["plausibel", "bestätigt"]);
    for (const [x, y] of [
      ["switch", "fw"],
      ["fw", "switch"],
    ] as const)
      expect(check(pair(x, y), "x", "y")).toEqual({
        ok: true,
        ruleId: "erl-fw-lan",
      });
  });

  it("bei gleichem Status gilt die erste Regel im Katalog", () => {
    const c = structuredClone(catalog);
    const sw = c.connectionRules.find((r) => r.id === "erl-switch-lan");
    const fw = c.connectionRules.find((r) => r.id === "erl-fw-lan");
    if (sw && fw) fw.status = sw.status;
    expect(check(pair("switch", "fw"), "x", "y", c).ruleId).toBe(
      "erl-switch-lan",
    );
  });
});

describe("Regel-Engine: Anschlussarten der Erlaubnisliste (T-105)", () => {
  const go = (
    a: string,
    pa: string | undefined,
    b: string,
    pb: string | undefined,
  ) => validateConnection(pair(a, b), "x", pa, "y", pb, catalog);

  it("KT, Primärsystem und Switch hängen am Router-LAN, nicht am WAN", () => {
    expect(go("kt", "lan0", "router", "lan1").ok).toBe(true);
    expect(go("kt", "lan0", "router", "wan")).toMatchObject({
      ok: false,
      ruleId: "G-3",
    });
    expect(go("pvs", "eth0", "router", "wan").ok).toBe(false);
    expect(go("switch", "p1", "router", "wan").ok).toBe(false);
    expect(go("fw", "lan", "router", "wan").ok).toBe(false);
    expect(go("fw", "wan", "router", "lan2").ok).toBe(true);
  });

  it("Zugang verbindet mit seinem WAN-Anschluss und dem Router-LAN", () => {
    expect(go("kon", "wan", "router", "lan1").ok).toBe(true);
    expect(go("kon", "lan", "router", "lan1").ok).toBe(false);
    expect(go("router", "lan1", "gateway", "wan").ok).toBe(true);
    expect(go("kon", "wan", "router", "wan").ok).toBe(false);
  });

  it("Router-WAN führt ins Internet, das Tablet hängt am WLAN", () => {
    expect(go("router", "wan", "internet", "netz").ok).toBe(true);
    expect(go("router", "lan1", "internet", "netz").ok).toBe(false);
    expect(go("tab", "wlan0", "router", "wlan").ok).toBe(true);
    expect(go("tab", "wlan0", "ap", "wlan").ok).toBe(true);
  });
});

describe("autoPorts (A-3)", () => {
  it("[A-3] wählt das erste freie verträgliche Anschlusspaar", () => {
    const t = pair("kt", "router");
    expect(autoPorts(t, "x", "y", catalog)).toEqual({ a: "lan0", b: "lan1" });
    expect(autoPorts(t, "y", "x", catalog)).toEqual({ a: "lan1", b: "lan0" });
  });

  it("[A-3] überspringt belegte Anschlüsse", () => {
    const t = topo(
      [
        ["x", "pc"],
        ["y", "switch"],
        ["z", "pc"],
      ],
      [["e1", "y", "p1", "z", "eth0"]],
    );
    expect(autoPorts(t, "x", "y", catalog)).toEqual({ a: "eth0", b: "p2" });
  });

  it("[A-3] liefert nichts ohne freies Paar oder bekanntes Gerät", () => {
    const t = topo(
      [
        ["x", "pc"],
        ["y", "switch"],
        ["z", "switch"],
      ],
      [["e1", "x", "eth0", "z", "p1"]],
    );
    expect(autoPorts(t, "x", "y", catalog)).toBeUndefined();
    expect(autoPorts(t, "x", "nix", catalog)).toBeUndefined();
    expect(autoPorts(t, "nix", "x", catalog)).toBeUndefined();
    expect(autoPorts(pair("pc", "vsdm"), "x", "y", catalog)).toBeUndefined();
  });

  it("[#241] Router und TI-Gateway verbinden über das LAN des Gateways", () => {
    const t = pair("router", "gateway");
    expect(autoPorts(t, "x", "y", catalog)).toEqual({ a: "lan1", b: "lan" });
    expect(autoPorts(t, "y", "x", catalog)).toEqual({ a: "lan", b: "lan1" });
    expect(autoPorts(pair("gateway", "vsdm"), "x", "y", catalog)).toEqual({
      a: "ti",
      b: "ti",
    });
    expect(autoPorts(pair("gateway", "zentral"), "x", "y", catalog)).toEqual({
      a: "ti",
      b: "netz",
    });
    expect(check(pair("gateway", "dns"), "x", "y").ok).toBe(false);
    expect(check(pair("vsdm", "gateway"), "x", "y").ok).toBe(true);
  });

  it("[A-3] Konnektor-LAN ist mehrfach und bleibt wählbar", () => {
    const t = topo(
      [
        ["x", "pvs"],
        ["y", "kon"],
        ["z", "kis"],
      ],
      [["e1", "y", "lan", "z", "app"]],
    );
    expect(autoPorts(t, "x", "y", catalog)).toEqual({ a: "app", b: "lan" });
  });
});

describe("WLAN-Erkennung (A-4)", () => {
  const t = topo(
    [
      ["tab", "tab"],
      ["ap", "ap"],
      ["pv", "pc"],
      ["s", "switch"],
    ],
    [
      ["w", "tab", "wlan0", "ap", "wlan"],
      ["c", "pv", "eth0", "s", "p1"],
      ["u", "tab", "usb0", "gone", "x"],
    ],
  );
  const edge = (id: string) =>
    t.edges.find((e) => e.id === id) as Topology["edges"][number];

  it("[A-4] eine Verbindung über wifi ist eine WLAN-Verbindung", () => {
    expect(isWlan(edge("w"), t, catalog)).toBe(true);
  });

  it("[A-4] Kabel- und unbekannte Verbindungen sind keine", () => {
    expect(isWlan(edge("c"), t, catalog)).toBe(false);
    expect(isWlan(edge("u"), t, catalog)).toBe(false);
  });
});

describe("TI 2.0: ZETA Guard, PoPP, VSDM 2.0 (#202)", () => {
  it.each(["vpn", "zentral", "gateway", "internet"])(
    "[#338] %s und IDP lassen sich verbinden",
    (x) => {
      expect(check(pair(x, "idp"), "x", "y").ok).toBe(true);
    },
  );

  it.each([
    ["V-4", "pvs"],
    ["V-5", "kt"],
    ["V-16", "switch"],
  ])("[#338] [%s] %s direkt an den IDP wird abgelehnt", (id, x) => {
    expect(check(pair(x, "idp"), "x", "y")).toMatchObject({
      ok: false,
      ruleId: id,
    });
  });

  it.each([
    ["internet", "zeta"],
    ["internet", "popp"],
    ["zeta", "vsdm2"],
  ])("%s und %s lassen sich verbinden", (a, b) => {
    for (const [x, y] of [
      [a, b],
      [b, a],
    ] as const)
      expect(check(pair(x, y), "x", "y").ok, `${x} → ${y}`).toBe(true);
  });

  it.each([
    ["zeta", "popp"],
    ["internet", "vsdm2"],
    ["vsdm2", "popp"],
    ["vsdm", "zeta"],
    ["zeta", "zeta"],
    ["kon", "zeta"],
    ["vpn", "vsdm2"],
    ["zentral", "popp"],
  ])("%s und %s sind nicht erlaubt", (a, b) => {
    expect(check(pair(a, b), "x", "y").ok).toBe(false);
  });

  it("zeta, popp und vsdm2 stehen in der Kategorie TI 2.0, vsdm bei den Fachdiensten, idp bei den zentralen Diensten", () => {
    const cat = (id: string) =>
      catalog.deviceTypes.find((t) => t.id === id)?.category;
    expect(["zeta", "popp", "vsdm2"].map(cat)).toEqual(["ti2", "ti2", "ti2"]);
    expect(cat("idp")).toBe("zentral");
    expect(cat("vsdm")).toBe("service");
  });
});

describe("Abhilfe in Ablehnungen (#320)", () => {
  // Verbindungen, zu denen die Meldungen und Prüfregeln raten
  it.each([
    ["V-5, V-14", "mkt", "pc"],
    ["V-5, V-18", "leser", "pc"],
    ["V-6", "pc", "switch"],
    ["V-6", "server", "switch"],
    ["V-6", "tab", "ap"],
    ["V-8", "switch", "router"],
    ["V-8", "ap", "switch"],
    ["V-12", "vpn", "kon"],
    ["V-19", "tim", "internet"],
    ["V-18", "kt", "switch"],
    ["V-18", "cardlink", "internet"],
    ["P-5", "kt", "kon"],
    ["P-19", "fw", "router"],
    ["P-33", "kon", "router"],
    ["P-33", "gateway", "router"],
    ["P-33", "gateway", "internet"],
  ])("[%s] %s und %s sind erlaubt", (_, a, b) => {
    expect(check(pair(a, b), "x", "y")).toMatchObject({ ok: true });
  });
});

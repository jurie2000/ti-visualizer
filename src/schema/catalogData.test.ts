import { describe, expect, it } from "vitest";
import regelwerk from "../../docu/001-ti-visualizer-baukasten/regelwerk.md?raw";
import { regelwerkRows } from "../../scripts/regelwerk.ts";
import { checkReferences, type Selector } from "./catalog";
import { loadCatalog } from "./loadCatalog";

const catalog = loadCatalog();

// Verträglichkeit zweier Anschlussarten nach der Liste im Katalog (ungeordnet).
const compatible = (a: string, b: string) =>
  catalog.portKinds.compatible.some(
    (p) => (p.a === a && p.b === b) || (p.a === b && p.b === a),
  );
const kinds = catalog.portKinds.kinds.map((k) => k.id);

describe("Echter Katalog: Geräte, Anschlüsse, Quellen (T-103)", () => {
  it("besteht Schema und Referenzprüfung", () => {
    expect(checkReferences(catalog)).toEqual([]);
  });

  it("[#333] meldet Fundstellen zu Dokumenten, die der Eintrag nicht nennt", () => {
    const refs = [{ source: "gibt-es-nicht", at: "Kap. 1" }];
    const flows = catalog.flows.map((f, i) =>
      i === 0 ? { ...f, refs, steps: f.steps.map((s) => ({ ...s, refs })) } : f,
    );
    const errors = checkReferences({ ...catalog, flows });
    expect(errors).toHaveLength(1 + (flows[0]?.steps.length ?? 0));
    expect(errors[0]).toMatch(/Quelle zur Fundstelle „gibt-es-nicht“ fehlt/);
  });

  it("jeder Gerätetyp hat genau einen Lexikon-Eintrag (#189)", () => {
    expect(catalog.lexicon.map((e) => e.id).sort()).toEqual(
      catalog.deviceTypes.map((t) => t.id).sort(),
    );
  });

  it("Anschlussarten sind genau die aus Regelwerk 2.1", () => {
    expect([...kinds].sort()).toEqual(
      [
        "app",
        "eth",
        "host",
        "net",
        "ti",
        "tun",
        "usb",
        "wan",
        "web",
        "wifi",
      ].sort(),
    );
  });

  it("[A-1] gleiche Anschlussarten passen zusammen, außer wan mit wan", () => {
    for (const k of kinds)
      expect(compatible(k, k), `${k}/${k}`).toBe(k !== "wan");
  });

  it("[A-6] Anwendungsverbindung passt zu eth, usb und app, in beide Richtungen", () => {
    for (const b of ["eth", "usb", "app"] as const) {
      expect(compatible("app", b), `app/${b}`).toBe(true);
      expect(compatible(b, "app"), `${b}/app`).toBe(true);
    }
  });

  it("[A-2] zusätzlich erlaubt: eth-wan, wan-net, tun-net, in beide Richtungen", () => {
    for (const [a, b] of [
      ["eth", "wan"],
      ["wan", "net"],
      ["tun", "net"],
    ] as const) {
      expect(compatible(a, b), `${a}/${b}`).toBe(true);
      expect(compatible(b, a), `${b}/${a}`).toBe(true);
    }
  });

  it("[A-1][A-2][A-6] alle übrigen Paare unterschiedlicher Arten sind unverträglich", () => {
    const allowed = new Set([
      "eth-wan",
      "net-wan",
      "net-tun",
      "app-eth",
      "app-usb",
    ]);
    for (const a of kinds)
      for (const b of kinds)
        if (a !== b)
          expect(compatible(a, b), `${a}/${b}`).toBe(
            allowed.has([a, b].sort().join("-")),
          );
  });

  it("Smartcards sind keine Knoten und haben keine Anschlüsse (D12)", () => {
    const cards = catalog.deviceTypes.filter((t) => t.category === "card");
    expect(cards.map((c) => c.id).sort()).toEqual([
      "egk",
      "hba",
      "hsmb",
      "smcb",
    ]);
    for (const c of cards) {
      expect(c.placeable).toBe(false);
      expect(c.ports).toEqual([]);
    }
    expect(
      catalog.deviceTypes
        .filter((t) => t.category !== "card")
        .every((t) => t.placeable),
    ).toBe(true);
  });

  it("jede Fähigkeit aus Regelwerk 1.9 gehört den genannten Gerätetypen", () => {
    const owners = (c: string) =>
      catalog.deviceTypes
        .filter((t) => t.capabilities.includes(c))
        .map((t) => t.id)
        .sort();
    expect(owners("cardSlots")).toEqual(["kt", "mkt"]);
    expect(owners("nfcCard")).toEqual([
      "cardlink",
      "epaapp",
      "erpapp",
      "mobil",
    ]);
    expect(owners("egkReader")).toEqual(["leser"]);
    expect(owners("hsmSlot")).toEqual(["gateway"]);
    expect(owners("zugang")).toEqual(["gateway", "kon"]);
    expect(owners("netConfig:konnektor")).toEqual(["gateway", "kon"]);
    expect(owners("netConfig:terminal")).toEqual(["cardlink", "kt"]);
    expect(owners("netConfig:router")).toEqual(["router"]);
    expect(owners("netConfig:infra")).toEqual(["ap", "fw", "switch"]);
    expect(owners("netConfig:client")).toEqual(
      ["kimcm", "pc", "server", "tab"].sort(),
    );
    expect(owners("workplace")).toEqual(["pc", "tab"]);
    expect(owners("trigger")).toEqual(["mobil", "pc", "server", "tab"]);
  });
});

// --- T-104: Verbindungsregeln und Protokolle ---------------------------------

/** Meldungen der Zeilen G-*, V-* und X-* (ID, Status, Quelle prüft check-regelwerk-katalog.ts). */
const expected = regelwerkRows(regelwerk)
  .filter((r) => /^[GVX]-/.test(r.id))
  .map((r) => ({
    id: r.id,
    // X-1 hat keine Meldungsspalte
    message: r.cells.length === 5 ? (r.cells[2] ?? "") : "",
  }));
const catalogRows = [
  ...catalog.baseChecks,
  ...catalog.reasonRules,
  ...catalog.exclusionRules.map((r) => ({ ...r, message: "" })),
];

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

describe("Echter Katalog: Verbindungsregeln und Protokolle (T-104)", () => {
  it("das Regelwerk nennt genau die Regeln dieses Tasks", () => {
    expect(expected.map((r) => r.id)).toEqual([
      "G-1",
      "G-2",
      "G-3",
      "G-4",
      "V-4",
      "V-5",
      "V-6",
      "V-7",
      "V-8",
      "V-9",
      "V-10",
      "V-12",
      "V-14",
      "V-15",
      "V-16",
      "V-17",
      "V-18",
      "V-19",
      "V-20",
      "V-21",
      "V-22",
      "X-1",
    ]);
  });

  it("Meldung im Katalog wie im Regelwerk (ID, Status, Quelle: check-regelwerk-katalog.ts)", () => {
    for (const rule of expected) {
      const found = catalogRows.find((r) => r.id === rule.id);
      expect(found, `${rule.id} fehlt`).toBeDefined();
      if (rule.message) expect(found?.message, rule.id).toBe(rule.message);
    }
  });

  it("der Katalog enthält keine weiteren G-, V- oder X-Regeln", () => {
    expect(catalogRows.map((r) => r.id).sort()).toEqual(
      expected.map((r) => r.id).sort(),
    );
  });

  it("[G-1][G-2][G-3][G-4] Grundprüfungen tragen die passende Prüfart", () => {
    expect(catalog.baseChecks.map((r) => [r.id, r.check])).toEqual([
      ["G-1", "self"],
      ["G-2", "duplicate"],
      ["G-3", "freePort"],
      ["G-4", "singleZugang"],
    ]);
  });

  it("[X-1] schließt Konnektor und TI-Gateway gegeneinander aus", () => {
    const [a, b] = catalog.exclusionRules[0]?.exclusive ?? [];
    expect([...members(a as Selector)].sort()).toEqual(["kon"]);
    expect([...members(b as Selector)]).toEqual(["gateway"]);
  });

  it("Konsistenz: keine Begründungsregel erfasst ein erlaubtes Paar", () => {
    const allowed = (x: string, y: string) =>
      catalog.connectionRules.some((r) => covers(r.a, r.b, x, y));
    for (const r of catalog.reasonRules) {
      let hits = 0;
      for (const x of placeable)
        for (const y of placeable) {
          if (!covers(r.a, r.b, x.id, y.id)) continue;
          if (r.except?.some((e) => covers(e.a, e.b, x.id, y.id))) continue;
          hits++;
          expect(allowed(x.id, y.id), `${r.id}: ${x.id}/${y.id}`).toBe(false);
        }
      expect(hits, `${r.id} trifft kein Paar`).toBeGreaterThan(0);
    }
  });

  it("Protokolle: sieben Verbindungsarten und die 14 Zeilen aus Regelwerk 3", () => {
    expect(catalog.protocols.connectionKinds.map((k) => k.id)).toEqual([
      "phys",
      "tcp",
      "vpn",
      "wlan",
      "inet",
      "usb",
      "host",
    ]);
    expect(catalog.protocols.protocols).toHaveLength(15);
    const byId = (id: string) =>
      catalog.protocols.protocols.find((p) => p.id === id);
    expect(byId("prot-kt-zugang")).toMatchObject({
      netPort: "4742",
      tls: true,
    });
    expect(byId("prot-mkt-ps")).toMatchObject({
      netPort: "keiner",
      tls: false,
    });
    expect(byId("prot-cardlink-zugang")?.netPort).toBeNull();
    expect(
      catalog.protocols.protocols
        .filter((p) => p.netPortStatus)
        .map((p) => p.id),
    ).toEqual([
      "prot-kt-zugang",
      "prot-ps-zugang",
      "prot-timc-tim",
      "prot-ps-erp",
    ]);
    expect(byId("prot-mkt-ps")?.b).toEqual({
      types: ["pvs", "kis", "avs", "pflege", "pc"],
    });
  });
});

describe("Echter Katalog: Nachbesserung T-401", () => {
  const action = (id: string) => catalog.actions.find((a) => a.id === id);
  const flow = (id: string) => catalog.flows.find((f) => f.id === id);

  it("[#338] E-Rezept- und ePA-Abläufe: SMC-B, IDP, dann der Fachdienst", () => {
    const abläufe = catalog.flows.filter(
      (f) =>
        !f.id.startsWith("app") &&
        f.steps.some((s) => s.from === "P" && ["erp", "epa"].includes(s.to)),
    );
    expect(abläufe).toHaveLength(9);
    for (const f of abläufe) {
      const wege = f.steps.map((s) => `${s.from}>${s.to}`);
      const i = wege.indexOf("P>idp");
      expect(wege.slice(i - 1, i + 2), f.id).toEqual(["P>K", "P>idp", "idp>P"]);
      expect(wege[i + 2], f.id).toMatch(/^P>(erp|epa)$/);
    }
  });

  it("[#275] E-Rezept: Rezept-ID vor der QES, CardLink mit SMC-B, App mit eGK über den IDP", () => {
    const steps = (id: string) =>
      flow(id)?.steps.map((s) => `${s.from}>${s.to}`);
    expect(steps("erezept")).toEqual([
      "P>K",
      "P>idp",
      "idp>P",
      "P>erp",
      "erp>P",
      "P>K",
      "K>T",
      "K>P",
      "P>erp",
      "erp>epa",
    ]);
    expect(steps("cardlinkErp")?.slice(-5)).toEqual([
      "P>K",
      "P>idp",
      "idp>P",
      "P>erp",
      "erp>P",
    ]);
    expect(steps("appErezeptEgk")).toEqual(["P>P", "P>idp", "idp>P", "P>erp"]);
  });

  it("[#342] PoPP nach der ZETA-Anmeldung, Apps über IDP-Dienst und Aktensystem", () => {
    const steps = (id: string) =>
      flow(id)?.steps.map((s) => `${s.from}>${s.to}`);
    expect(steps("popp")).toEqual(["P>popp", "T>P", "popp>P"]);
    expect(steps("appErezept")).toEqual([
      "P>idp",
      "P>idpsek",
      "idp>P",
      "P>erp",
    ]);
    expect(steps("appEpa")).toEqual(["P>epa", "P>idpsek", "P>epa"]);
    for (const id of ["popp", "appErezept", "appEpa"])
      expect(flow(id)?.steps.every((s) => s.refs)).toBe(true);
  });

  // Ohne belegte Stelle: eAU-Adresssuche und Quittung (nur KBV-Anlage), Aufruf und
  // Ergebnis beim Medikationsplan. Neue Schritte brauchen eine Fundstelle.
  it("[#344] jede Aktion und jeder Schritt nennt eine Fundstelle", () => {
    expect(catalog.actions.filter((a) => !a.refs).map((a) => a.id)).toEqual([]);
    expect(
      catalog.flows.flatMap((f) =>
        f.steps.flatMap((s, i) => (s.refs ? [] : `${f.id} ${String(i + 1)}`)),
      ),
    ).toEqual(["emp 1", "emp 3", "emp 4", "eau 4", "eau 9", "eau 11"]);
  });

  it("[#323] zeta: SMC-B → ZETA Guard ohne IDP", () => {
    expect(flow("zeta")?.steps.map((s) => `${s.from}>${s.to}`)).toEqual([
      "P>K",
      "K>T",
      "T>K",
      "K>P",
      "P>zeta",
      "zeta>P",
    ]);
    expect(action("zeta-anmelden")?.requires).toMatchObject({
      all: [{ need: "zugang" }, { card: "smcb" }, { service: "zeta" }],
    });
  });

  it("Regelwerk 7: Rezeptcode-Weg ohne eGK- und VSDM-Schritte", () => {
    expect(action("erezept-einloesen-code")?.flow).toBe("erezeptEinloesenCode");
    const code = flow("erezeptEinloesenCode")?.steps ?? [];
    const egk = flow("erezeptEinloesen")?.steps ?? [];
    expect(code.map((s) => [s.from, s.to])).toEqual(
      egk.slice(2).map((s) => [s.from, s.to]),
    );
    expect(code.some((s) => s.to === "VSDM")).toBe(false);
  });

  it("Regelwerk 6.3: AVS liest den Medikationsplan nur mit SMC-B", () => {
    expect(action("medikationsplan-lesen")?.offeredBy).toEqual({
      types: ["pvs", "kis"],
    });
    const avs = action("medikationsplan-lesen-avs");
    expect(avs?.offeredBy).toEqual({ types: ["avs"] });
    const json = JSON.stringify(avs?.requires);
    expect(json).toContain('"smcb"');
    expect(json).not.toContain('"hba"');
  });

  it("Regelwerk 6.5: mobiles KT liest die eGK offline, Authentisierung bestätigt", () => {
    expect(action("mkt-egk-offline-einlesen")?.status).toBe("bestätigt");
  });

  it("[#287] mobiles KT: Card-to-Card vor dem Lesen und Speichern", () => {
    expect(flow("mobkt")?.steps.map((x) => `${x.from}>${x.to}`)).toEqual([
      "mkt>mkt",
      "mkt>mkt",
      "mkt>P",
    ]);
    expect(flow("mobkt")?.steps[0]?.tech).toBe("Card-to-Card");
  });

  it("[#336] Notfalldaten: Card-to-Card vor dem Zugriff, Signatur nur beim Schreiben des Datensatzes", () => {
    const labels = (id: string) => flow(id)?.steps.map((x) => x.label);
    expect(labels("notfalldaten")?.slice(1, 3)).toEqual([
      "Karten prüfen",
      "eGK ansprechen",
    ]);
    expect(labels("notfalldatenSchreiben")?.slice(1, 6)).toEqual([
      "Notfalldatensatz unterschreiben",
      "Unterschriebenen Datensatz erhalten",
      "Schreibauftrag erteilen",
      "Karten prüfen",
      "Auf die eGK schreiben",
    ]);
    expect(action("notfalldaten-schreiben")?.flow).toBe(
      "notfalldatenSchreiben",
    );
    for (const id of ["notfalldaten-lesen", "erklaerungen-schreiben"])
      expect(action(id)?.flow, id).toBe("notfalldaten");
  });

  it("[#316] Schritttitel ohne Klammern und Wegkürzel, die Technik steht in `tech`", () => {
    for (const f of catalog.flows)
      for (const s of f.steps) expect(s.label, f.id).not.toMatch(/[()→]/);
  });

  it("[#317] Titel höchstens 5 Wörter, Texte höchstens 2 Sätze und 30 Wörter", () => {
    const words = (t: string) => t.split(/\s+/).length;
    for (const f of catalog.flows)
      for (const [i, s] of f.steps.entries()) {
        const at = `${f.id} ${String(i + 1)}`;
        expect(words(s.label), at).toBeLessThanOrEqual(5);
        for (const t of [s.text, s.textNfc, s.textReader, s.textCloud]) {
          if (!t) continue;
          // Hinweise auf Vereinfachungen des Modells zählen nicht mit
          const sentences = t
            .split(/(?<=\.) (?=[A-ZÄÖÜ])/)
            .filter((x) => !x.startsWith("Im Modell"));
          expect(sentences.length, at).toBeLessThanOrEqual(2);
          expect(words(sentences.join(" ")), at).toBeLessThanOrEqual(30);
        }
      }
  });

  it("[#318] Modellhinweise im Lexikon stehen nur in `model`", () => {
    for (const { id, short, purpose, where, ...e } of catalog.lexicon)
      expect(
        [short, purpose, where, e.connected, e.fault, e.confusion].join(" "),
        id,
      ).not.toMatch(/Vereinfachung|ältere Dateien|im Modell/i);
  });

  it("Regelwerk 7: eAU: QES durch das Primärsystem vor dem Versand, Quittung über das Clientmodul (#275)", () => {
    const steps = flow("eau")?.steps ?? [];
    expect(steps.map((s) => `${s.from}>${s.to}`)).toEqual([
      "P>K",
      "K>T",
      "K>P",
      "P>vzd",
      "P>kimcm",
      "kimcm>K",
      "kimcm>kim",
      "kim>kk",
      "kk>kim",
      "kim>kimcm",
      "kimcm>P",
    ]);
    // eArztbrief: auch hier signiert das Primärsystem
    expect(flow("kim")?.steps[0]).toMatchObject({ from: "P", to: "K" });
  });
});

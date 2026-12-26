import { describe, expect, it } from "vitest";
import type { Node, Topology } from "../schema";
import { loadCatalog } from "../schema/loadCatalog";
import { availableActions, issueToken } from "./actions";
import { runChecks } from "./checks";
import { validateConnection } from "./rules";
import { bindFlow } from "./simulation";

// KIM-Nachricht ablegen und abholen, Hebamme und Krankenhaus am selben TI-Gateway (Issue #256)
const catalog = loadCatalog();
const preset = catalog.presets.find((p) => p.id === "kim-hebamme-krankenhaus")
  ?.topology as Topology;
const node = (t: Topology, id: string) =>
  t.nodes.find((n) => n.id === id) as Node;
const run = (
  t: Topology,
  trigger: string,
  id: string,
  mode: "simple" | "advanced" = "simple",
) => {
  const a = availableActions(node(t, trigger), t, catalog, mode).find(
    (x) => x.id === id,
  );
  if (!a) throw new Error(`Aktion ${id} fehlt`);
  return a;
};
const without = (t: Topology, ...ids: string[]): Topology => ({
  ...t,
  nodes: t.nodes.filter((n) => !ids.includes(n.id)),
  edges: t.edges.filter((e) => e.ends.every((x) => !ids.includes(x.node))),
});
const action = (id: string) =>
  catalog.actions.find((a) => a.id === id) as (typeof catalog.actions)[number];
const steps = (t: Topology, trigger: string, id: string) =>
  bindFlow(
    catalog.flows.find((f) => f.id === action(id).flow) as never,
    node(t, trigger),
    t,
    catalog,
  );
const issue = (t: Topology, trigger: string, id: string) =>
  issueToken(action(id).issues as never, node(t, trigger), t, catalog);

describe("KIM-Nachricht senden und abholen (#256)", () => {
  it("Preset lädt ohne Fehler und ohne Token", () => {
    expect(preset.tokens).toBeUndefined();
    const fehler = runChecks(preset, "advanced", catalog).filter(
      (f) => f.severity === "Fehler",
    );
    expect(fehler.map((f) => f.id)).toEqual([]);
  });

  it.each(["simple", "advanced"] as const)(
    "Hebamme legt ab, Krankenhaus holt ab, im Modus %s",
    (mode) => {
      let t = preset;
      expect(run(t, "pc-1", "kim-abholen", mode)).toMatchObject({
        enabled: false,
        disabledReason:
          "Keine KIM-Nachricht für dieses System auf dem KIM-Fachdienst.",
      });
      const senden = run(t, "mobil-1", "kim-senden", mode);
      expect(senden.enabled, senden.disabledReason).toBe(true);
      const versand = steps(t, "mobil-1", "kim-senden");
      expect(versand.map((s) => s.problem)).toEqual(
        versand.map(() => undefined),
      );
      // Hebamme: VPN des Clientmoduls über das Internet zum Gateway, nicht am Gateway-LAN
      expect(versand.at(-1)?.nodes).toEqual(
        expect.arrayContaining(["kimcm-1", "internet-1", "gateway-1", "kim-1"]),
      );

      t = issue(t, "mobil-1", "kim-senden");
      expect(t.tokens?.kim).toEqual(["pvs-1"]);
      // die eigene Nachricht holt das Smartphone nicht ab
      expect(run(t, "mobil-1", "kim-abholen", mode).enabled).toBe(false);
      const abholen = run(t, "pc-1", "kim-abholen", mode);
      expect(abholen.enabled, abholen.disabledReason).toBe(true);
      const weg = steps(t, "pc-1", "kim-abholen");
      expect(weg.map((s) => s.problem)).toEqual(weg.map(() => undefined));
      expect(weg[0]?.nodes[0]).toBe("kis-1");
      expect(weg[1]?.nodes).toEqual(
        expect.arrayContaining(["kim-1", "gateway-1", "kimcm-2"]),
      );
      // Krankenhaus: Clientmodul → Router → Internet → Gateway
      expect(weg[1]?.nodes).toEqual(
        expect.arrayContaining(["router-1", "internet-1"]),
      );

      t = issue(t, "pc-1", "kim-abholen");
      expect(t.tokens?.kim).toEqual([]);
      expect(run(t, "pc-1", "kim-abholen", mode).enabled).toBe(false);
    },
  );

  it("Gegenrichtung: Krankenhaus sendet, Smartphone holt ab", () => {
    const t = issue(preset, "pc-1", "kim-senden");
    expect(t.tokens?.kim).toEqual(["kis-1"]);
    expect(run(t, "mobil-1", "kim-abholen").enabled).toBe(true);
    expect(run(t, "pc-1", "kim-abholen").enabled).toBe(false);
  });

  it("ohne KIM-Fachdienst oder ohne Clientmodule gesperrt, mit Begründung", () => {
    const t = { ...preset, tokens: { kim: ["pvs-1"] } };
    for (const [ohne, trigger, text] of [
      [["kim-1"], "pc-1", "KIM-Fachdienst fehlt"],
      [["kimcm-1", "kimcm-2"], "pc-1", "KIM-Clientmodul fehlt"],
      [["kimcm-1", "kimcm-2"], "mobil-1", "KIM-Clientmodul fehlt"],
    ] as const) {
      const a = run(
        without(t, ...ohne),
        trigger,
        trigger === "pc-1" ? "kim-abholen" : "kim-senden",
      );
      expect(a.enabled).toBe(false);
      expect(a.disabledReason).toContain(text);
    }
  });

  it("Zustand: je Absender eine Nachricht, zwei Absender nacheinander, nichts zu holen", () => {
    const einmal = issue(preset, "mobil-1", "kim-senden");
    expect(issue(einmal, "mobil-1", "kim-senden").tokens?.kim).toEqual([
      "pvs-1",
    ]);
    const zwei = { ...preset, tokens: { kim: ["pvs-1", "mobil-1"] } };
    expect(issue(zwei, "pc-1", "kim-abholen").tokens?.kim).toEqual(["mobil-1"]);
    const gemischt = {
      ...preset,
      tokens: { kim: ["gibt-es-nicht", "mobil-1"] },
    };
    expect(issue(gemischt, "pc-1", "kim-abholen").tokens?.kim).toEqual([
      "gibt-es-nicht",
    ]);
    const eigene = { ...preset, tokens: { kim: ["kis-1"] } };
    expect(issue(eigene, "pc-1", "kim-abholen").tokens?.kim).toEqual(["kis-1"]);
  });

  it("Absender, den es nicht mehr gibt, zählt nicht als Nachricht", () => {
    const t = { ...preset, tokens: { kim: ["gibt-es-nicht"] } };
    expect(run(t, "pc-1", "kim-abholen").enabled).toBe(false);
  });

  it("ohne HSM-B und SMC-B ist Senden gesperrt, mit SMC-B am Krankenhaus offen", () => {
    const ohne = (kinds: string[]): Topology => ({
      ...preset,
      nodes: preset.nodes.map((n) => ({
        ...n,
        cards: n.cards?.filter((c) => !kinds.includes(c.kind)),
      })),
    });
    const keine = run(ohne(["hsmb", "smcb"]), "mobil-1", "kim-senden");
    expect(keine.enabled).toBe(false);
    expect(keine.disabledReason).toContain("HSM-B");
    expect(run(ohne(["hsmb"]), "pc-1", "kim-senden").enabled).toBe(true);
  });

  it("Rollenbindung: das Clientmodul mit direkter Kante zum PS gewinnt", () => {
    const hebamme = steps(preset, "mobil-1", "kim-senden")[1]?.nodes;
    expect(hebamme).toContain("kimcm-1");
    expect(hebamme).not.toContain("kimcm-2");
    const klinik = steps(preset, "pc-1", "kim-abholen")[0]?.nodes;
    expect(klinik).toContain("kimcm-2");
    expect(klinik).not.toContain("kimcm-1");
  });

  it("[#280] Verzeichnisdienst am Internet erlaubt, KIM findet ihn weiter über den Zugang", () => {
    const port = (type: string, kind: string) =>
      catalog.deviceTypes
        .find((d) => d.id === type)
        ?.ports.find((p) => p.kind === kind)?.id as string;
    const ends = [
      { node: "vzd-1", port: port("vzd", "net") },
      { node: "internet-1", port: port("internet", "net") },
    ] as const;
    expect(
      validateConnection(
        preset,
        ends[0].node,
        ends[0].port,
        ends[1].node,
        ends[1].port,
        catalog,
      ),
    ).toMatchObject({ ok: true });
    const t: Topology = {
      ...preset,
      edges: [...preset.edges, { id: "vzd-net", fault: false, ends }] as never,
    };
    const suche = steps(t, "pc-1", "kim-senden").find((s) =>
      s.nodes.includes("vzd-1"),
    );
    expect(suche?.problem).toBeUndefined();
    expect(suche?.nodes).toContain("gateway-1");
  });
});

describe("KIM-Aktionen sind bis zur letzten Voraussetzung gesperrt (#496)", () => {
  const praxis = catalog.presets.find((p) => p.id === "praxis")
    ?.topology as Topology;
  const ohneTyp = (type: string) =>
    without(
      praxis,
      ...praxis.nodes.filter((n) => n.type === type).map((n) => n.id),
    );

  it.each([
    ["kim-senden", "vzd", /^Verzeichnisdienst .* fehlt in der Topologie/],
    ["earztbrief-kim", "vzd", /^Verzeichnisdienst .* fehlt in der Topologie/],
    ["eau-senden", "vzd", /^Verzeichnisdienst .* fehlt in der Topologie/],
    ["eau-senden", "kk", /^Krankenkasse .* fehlt in der Topologie/],
    ["kim-senden", "zentral", /^Verzeichnisdienst .* nicht erreichbar/],
    ["earztbrief-kim", "zentral", /^Verzeichnisdienst .* nicht erreichbar/],
    ["eau-senden", "zentral", /^Verzeichnisdienst .* nicht erreichbar/],
  ])("%s ohne %s", (id, type, grund) => {
    expect(run(praxis, "pc1", id).enabled).toBe(true);
    const gesperrt = run(ohneTyp(type), "pc1", id);
    expect(gesperrt.enabled).toBe(false);
    expect(gesperrt.disabledReason).toMatch(grund);
  });
});

import { describe, expect, it } from "vitest";
import { loadCatalog, type AnyCard, type Topology } from "../../schema";
import { checkReferences } from "../../schema/references";
import { availableActions } from "../flow/actions";
import { unplugCard } from "./cards";

const catalog = loadCatalog();
const { types } = catalog.institutions;
type Institution = (typeof types)[number]["id"];

/** Preset, dessen SMC-B und HSM-B alle dieselbe Einrichtungsart tragen (`undefined`: keine Angabe). */
const mit = (preset: string, institution?: Institution): Topology => {
  const t = catalog.presets.find((p) => p.id === preset)?.topology;
  if (!t) throw new Error(`Preset ${preset} fehlt`);
  const change = (c: AnyCard): AnyCard =>
    c.kind === "smcb" || c.kind === "hsmb" ? { ...c, institution } : c;
  return {
    ...t,
    nodes: t.nodes.map((n) =>
      n.cards ? { ...n, cards: n.cards.map(change) } : n,
    ),
  };
};
const aktion = (t: Topology, node: string, id: string) => {
  const n = t.nodes.find((x) => x.id === node);
  if (!n) throw new Error(`Gerät ${node} fehlt`);
  return availableActions(n, t, catalog).find((a) => a.id === id);
};

const MED = [
  "oid_praxis_arzt",
  "oid_zahnarztpraxis",
  "oid_praxis_psychotherapeut",
  "oid_krankenhaus",
] as const;
const REHA = "oid_institution-vorsorge-reha";
const APO = ["oid_oeffentliche_apotheke", "oid_krankenhausapotheke"] as const;
const ALLE = types.map((t) => t.id);

describe("Einrichtungsart (K-14, #375)", () => {
  // Erwartung aus der Tabelle in Regelwerk 5, nicht aus dem Katalog abgeleitet.
  it.each<[string, string, string, readonly Institution[]]>([
    ["praxis-parallel", "pc-1", "vsdm2-pruefen", [...MED, ...APO]],
    ["praxis", "pc1", "erezept-ausstellen", [...MED, REHA]],
    ["apotheke", "pc1", "erezept-einloesen-egk", APO],
    ["apotheke", "pc1", "erezept-einloesen-code", APO],
    ["apotheke", "pc1", "erezept-zurueckgeben", APO],
    ["apotheke", "pc1", "erezept-quittung-abrufen", APO],
    ["praxis", "pc1", "befund-epa-hochladen", [...MED, REHA]],
    ["praxis", "pc1", "eau-epa-hochladen", [...MED, REHA]],
    [
      "pflegeheim",
      "pc1",
      "epa-dokument-pflege",
      ALLE.filter((a) => a !== "oid_krankenhausapotheke"),
    ],
    ["reha-klinik", "pc1", "vsdm-pruefen", ALLE],
    ["reha-klinik", "pc1", "kim-senden", ALLE],
  ])("%s, %s: %s", (preset, node, id, allowed) => {
    expect(aktion(mit(preset), node, id)?.enabled).toBe(true);
    expect(
      ALLE.filter((art) => aktion(mit(preset, art), node, id)?.enabled),
    ).toEqual(ALLE.filter((art) => allowed.includes(art)));
  });

  it("nennt Karte, Einrichtungsart und Fundstelle, vor allen anderen Gründen", () => {
    const grund =
      "SMC-B „Vorsorge und Rehabilitation“ ist für VSDM 2.0 nicht zugelassen (A_26743).";
    for (const preset of ["praxis-parallel", "praxis"])
      expect(
        aktion(
          mit(preset, REHA),
          preset === "praxis" ? "pc1" : "pc-1",
          "vsdm2-pruefen",
        )?.disabledReason,
      ).toBe(grund);
  });

  it("gilt auch für das HSM-B der eigenen Software", () => {
    const grund = (art: Institution) =>
      aktion(mit("hebamme-mobil", art), "mobil-1", "epa-gateway")
        ?.disabledReason;
    expect(grund("oid_krankenhausapotheke")).toContain(
      "HSM-B „Krankenhausapotheke“",
    );
    expect(grund("oid_institution-geburtshilfe")).toContain("PoPP-Token");
  });

  it("ohne gesteckte SMC-B bleibt es bei der üblichen Begründung", () => {
    const t = unplugCard(
      mit("praxis", "oid_institution-pflege"),
      "kt1",
      "smcb",
    );
    expect(aktion(t, "pc1", "erezept-ausstellen")?.disabledReason).toBe(
      "Keine SMC-B gesteckt.",
    );
  });

  it("[#376] jede SMC-B und jedes HSM-B der Presets trägt eine Einrichtungsart", () => {
    const ohne = catalog.presets.flatMap((p) =>
      p.topology.nodes.flatMap((n) =>
        (n.cards ?? [])
          .filter(
            (c) => (c.kind === "smcb" || c.kind === "hsmb") && !c.institution,
          )
          .map(() => `${p.id}/${n.id}`),
      ),
    );
    expect(ohne).toEqual([]);
  });

  it("die Prüfung des Katalogs meldet eine unbekannte Aktion", () => {
    const [first, ...rest] = catalog.institutions.limits;
    if (!first) throw new Error("keine Zulassung");
    const limits = [{ ...first, actions: ["weg"] }, ...rest];
    expect(
      checkReferences({
        ...catalog,
        institutions: { ...catalog.institutions, limits },
      }),
    ).toEqual([`Zulassung ${first.id}: Aktion „weg“ fehlt`]);
  });
});

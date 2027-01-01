import type { Catalog, Topology } from "../../schema";

export interface PresetMarks {
  /** TI 1.0 und TI 2.0 können im selben Preset nebeneinander stehen. */
  stufen: ("1.0" | "2.0")[];
  zugang: "Konnektor" | "TI-Gateway" | null;
  /** Namen der Einrichtungsarten der SMC-B und HSM-B (K-14), in Katalogreihenfolge. */
  arten: string[];
}

const hat = (t: Topology, ...types: string[]) =>
  t.nodes.some((n) => types.includes(n.type));

/** Leitet die Marken der Preset-Bibliothek (#378) aus den Geräten ab, der Katalog bleibt unverändert. */
export function presetMarks(
  t: Topology,
  types: Catalog["institutions"]["types"],
): PresetMarks {
  const used = new Set(
    t.nodes.flatMap((n) =>
      (n.cards ?? []).flatMap((c) =>
        c.kind === "smcb" || c.kind === "hsmb" ? (c.institution ?? []) : [],
      ),
    ),
  );
  return {
    arten: types.filter((a) => used.has(a.id)).map((a) => a.name),
    stufen: [
      ...(hat(t, "kon", "konrz", "kt", "kimcm") ? (["1.0"] as const) : []),
      ...(hat(t, "zeta", "popp", "vsdm2") ? (["2.0"] as const) : []),
    ],
    zugang: hat(t, "kon", "konrz")
      ? "Konnektor"
      : hat(t, "gateway")
        ? "TI-Gateway"
        : null,
  };
}

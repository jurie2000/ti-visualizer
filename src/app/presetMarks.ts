import type { Topology } from "../schema";

export interface PresetMarks {
  /** TI 1.0 und TI 2.0 können im selben Preset nebeneinander stehen. */
  stufen: ("1.0" | "2.0")[];
  zugang: "Konnektor" | "TI-Gateway" | null;
}

const hat = (t: Topology, ...types: string[]) =>
  t.nodes.some((n) => types.includes(n.type));

/** Leitet die Marken der Preset-Bibliothek (#378) aus den Geräten ab, der Katalog bleibt unverändert. */
export function presetMarks(t: Topology): PresetMarks {
  return {
    stufen: [
      ...(hat(t, "kon", "kt", "kimcm") ? (["1.0"] as const) : []),
      ...(hat(t, "zeta", "popp", "vsdm2") ? (["2.0"] as const) : []),
    ],
    zugang: hat(t, "kon")
      ? "Konnektor"
      : hat(t, "gateway")
        ? "TI-Gateway"
        : null,
  };
}

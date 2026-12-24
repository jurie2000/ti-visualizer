import { useCatalog } from "../store";
import { presetMarks } from "./presetMarks";

// Erwartete Marken je Preset, geprüft an den Geräten und Beschreibungen (#378).
const ERWARTET: Record<string, [string[], string | null]> = {
  praxis: [["1.0"], "Konnektor"],
  apotheke: [["1.0"], "Konnektor"],
  krankenhaus: [["1.0"], "TI-Gateway"],
  klinikum: [["1.0"], "TI-Gateway"],
  "praxis-parallel": [["1.0", "2.0"], "TI-Gateway"],
  "hebamme-mobil": [["2.0"], "TI-Gateway"],
  "pflege-mobil": [["1.0", "2.0"], "TI-Gateway"],
  "kim-hebamme-krankenhaus": [["1.0"], "TI-Gateway"],
  "mvz-cloud": [["1.0"], "TI-Gateway"],
  pflegeheim: [["1.0"], "TI-Gateway"],
  "reha-klinik": [["1.0"], "TI-Gateway"],
  uniklinik: [["1.0"], "TI-Gateway"],
  "apotheke-popp": [["1.0", "2.0"], "TI-Gateway"],
};

describe("presetMarks (#378)", () => {
  it("leitet TI-Stufe und Zugang für jedes Preset des Katalogs ab", () => {
    const presets = useCatalog.getState().catalog.presets;
    expect(presets.map((p) => p.id).sort()).toEqual(
      Object.keys(ERWARTET).sort(),
    );
    for (const p of presets) {
      const m = presetMarks(p.topology);
      const [stufen, zugang] = ERWARTET[p.id] ?? [[], null];
      expect([p.id, m.stufen, m.zugang]).toEqual([p.id, stufen, zugang]);
    }
  });
});

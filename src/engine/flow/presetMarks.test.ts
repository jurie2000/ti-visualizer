import { loadCatalog } from "../../schema";
import { presetMarks } from "./presetMarks";

// Erwartete Marken je Preset, geprüft an Geräten, Karten und Beschreibungen (#378, #382).
const ERWARTET: Record<string, [string[], string | null, string[]]> = {
  praxis: [["1.0"], "Konnektor", ["Arztpraxis"]],
  apotheke: [["1.0"], "Konnektor", ["Öffentliche Apotheke"]],
  krankenhaus: [["1.0"], "TI-Gateway", ["Krankenhaus"]],
  klinikum: [["1.0"], "TI-Gateway", ["Krankenhaus"]],
  "praxis-parallel": [["1.0", "2.0"], "TI-Gateway", ["Arztpraxis"]],
  "hebamme-mobil": [["2.0"], "TI-Gateway", ["Geburtshilfe (Hebamme)"]],
  "pflege-mobil": [["1.0", "2.0"], "TI-Gateway", ["Pflege"]],
  "kim-hebamme-krankenhaus": [
    ["1.0"],
    "TI-Gateway",
    ["Krankenhaus", "Geburtshilfe (Hebamme)"],
  ],
  "mvz-cloud": [["1.0"], "TI-Gateway", ["Arztpraxis"]],
  pflegeheim: [["1.0"], "TI-Gateway", ["Pflege"]],
  "reha-klinik": [["1.0"], "TI-Gateway", ["Vorsorge und Rehabilitation"]],
  uniklinik: [["1.0"], "TI-Gateway", ["Krankenhaus"]],
  "apotheke-popp": [["1.0", "2.0"], "TI-Gateway", ["Öffentliche Apotheke"]],
  "zwei-kliniken": [["1.0"], "TI-Gateway", ["Krankenhaus"]],
  "klinik-campus": [["1.0"], "TI-Gateway", ["Krankenhaus"]],
  "onkologie-apotheke": [
    ["1.0"],
    "Konnektor",
    ["Arztpraxis", "Öffentliche Apotheke"],
  ],
};

describe("presetMarks (#378)", () => {
  it("leitet TI-Stufe, Zugang und Einrichtungsart für jedes Preset des Katalogs ab", () => {
    const { presets, institutions } = loadCatalog();
    const types = institutions.types;
    expect(presets.map((p) => p.id).sort()).toEqual(
      Object.keys(ERWARTET).sort(),
    );
    for (const p of presets) {
      const m = presetMarks(p.topology, types);
      const [stufen, zugang, arten] = ERWARTET[p.id] ?? [[], null, []];
      expect([p.id, m.stufen, m.zugang, m.arten]).toEqual([
        p.id,
        stufen,
        zugang,
        arten,
      ]);
    }
  });
});

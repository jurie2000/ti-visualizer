import { describe, expect, it } from "vitest";
import { Topology, loadCatalog, type Chapter } from "../../schema";
import {
  chapterPlace,
  chapterReady,
  chapterTitle,
  noLanding,
  wards,
} from "./scenario";
import { bindFlow } from "./bindFlow";

const catalog = loadCatalog();
const load = (id: string) => {
  const preset = catalog.presets.find((p) => p.id === id);
  if (!preset) throw new Error(id);
  return preset.topology;
};
const klinikum = load("klinikum");
const chapters = klinikum.scenarios?.[0]?.chapters ?? [];
const action = (node: string, id: string): Chapter => ({
  id: "k",
  kind: "aktion",
  node,
  action: id,
});

describe("[S-3] Vorlage Notaufnahme", () => {
  it.each(chapters.filter((c) => c.kind === "aktion"))(
    "$action läuft ohne Problem durch",
    (chapter) => {
      const ready = chapterReady(chapter, klinikum, catalog);
      expect(ready).toMatchObject({ ok: true });
      const flow = catalog.flows.find(
        (f) =>
          f.id === catalog.actions.find((a) => a.id === chapter.action)?.flow,
      );
      const node = klinikum.nodes.find((n) => n.id === chapter.node);
      if (!flow || !node || !ready.ok) throw new Error(chapter.id);
      const steps = bindFlow(flow, node, klinikum, catalog, ready.terminal);
      expect(steps.filter((s) => s.problem)).toEqual([]);
    },
  );

  it("beginnt mit dem Rettungswagen und endet zu Hause", () => {
    expect(chapters.map((c) => c.kind)).toEqual([
      "rettungswagen",
      ...Array<string>(6).fill("aktion"),
      "heimweg",
    ]);
  });
});

describe("[S-3] Grund, warum ein Kapitel anhält", () => {
  it("fehlendes Gerät und unpassende Aktion", () => {
    expect(
      chapterReady(action("weg", "erezept-ausstellen"), klinikum, catalog),
    ).toEqual({ ok: false, reason: "Das Gerät dieses Kapitels fehlt." });
    expect(chapterReady(action("na_pc", "nix"), klinikum, catalog)).toEqual({
      ok: false,
      reason: "Dieses Gerät bietet die Aktion nicht an.",
    });
  });

  it("nennt die nicht erfüllte Voraussetzung", () => {
    const ohneKabel = { ...klinikum, edges: [] };
    const r = chapterReady(
      action("na_pc", "erezept-ausstellen"),
      ohneKabel,
      catalog,
    );
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toBeTruthy();
  });
});

it("[S-1] Titel und Ort eines Kapitels", () => {
  const size = { width: 148, height: 64 };
  const name = () => "AP-1";
  expect(chapterTitle(action("na_pc", "nix"), catalog)).toBe(
    "Unbekannte Aktion",
  );
  expect(chapterTitle({ id: "a", kind: "zufuss" }, catalog)).toBe(
    "Ankunft zu Fuß",
  );
  expect(chapterPlace(action("na_pc", "x"), klinikum, name, size)).toBe(
    "Notaufnahme, AP-1",
  );
  expect(chapterPlace(action("weg", "x"), klinikum, name, size)).toBe(
    "Gerät fehlt",
  );
});

describe("[S-1] Prüfung geöffneter Dateien", () => {
  const parse = (list: unknown) =>
    Topology.safeParse({ ...klinikum, scenarios: list }).success;
  const c = { id: "c", kind: "zufuss" };
  it("lehnt doppelte IDs, Aktionen ohne Ziel und zu viele Kapitel ab", () => {
    expect(parse([{ id: "s", name: "S", chapters: [c] }])).toBe(true);
    expect(parse([{ id: "s", name: "S", chapters: [c, c] }])).toBe(false);
    const s = { id: "s", name: "S", chapters: [c] };
    expect(parse([s, s])).toBe(false);
    expect(
      parse([{ id: "s", name: "S", chapters: [{ id: "c", kind: "aktion" }] }]),
    ).toBe(false);
    const many = Array.from({ length: 31 }, (_, i) => ({
      ...c,
      id: String(i),
    }));
    expect(parse([{ id: "s", name: "S", chapters: many }])).toBe(false);
  });
  it("behält Kapitel, deren Gerät gelöscht ist", () => {
    expect(
      parse([{ id: "s", name: "S", chapters: [action("weg", "x")] }]),
    ).toBe(true);
  });
});

it("[S-6] der Hubschrauber braucht eine große Klinik ab drei Stockwerken (#568)", () => {
  const size = { width: 116, height: 62 };
  expect(noLanding(klinikum, catalog, size)).toBeUndefined();
  for (const id of ["krankenhaus", "mvz-cloud", "praxis-parallel"])
    expect(noLanding(load(id), catalog, size)).toMatch(/große Klinik/);
  const zones = klinikum.zones.filter((z) => z.level !== 2);
  expect(noLanding({ ...klinikum, zones }, catalog, size)).toMatch(
    /drei Stockwerken/,
  );
});

describe("[S-8] stationäre Aufnahme", () => {
  const size = { width: 116, height: 62 };
  const stay: Chapter = { id: "s", kind: "stationaer", room: "z-pat" };

  it("nur Zimmer in einer Klinik nehmen Patienten auf", () => {
    expect(wards(klinikum, catalog, size).map((z) => z.id)).toContain("z-pat");
    expect(wards(load("praxis-parallel"), catalog, size)).toEqual([]);
  });

  it("nennt Titel und Zimmer", () => {
    expect(chapterTitle(stay, catalog)).toBe("Stationäre Aufnahme");
    expect(chapterPlace(stay, klinikum, () => "", size)).toBe(
      "Patientenzimmer (WLAN)",
    );
    expect(
      chapterPlace({ ...stay, room: "weg" }, klinikum, () => "", size),
    ).toBe("Zimmer fehlt");
  });

  it("braucht in der Datei ein Zimmer", () => {
    const parse = (chapter: unknown) =>
      Topology.safeParse({
        ...klinikum,
        scenarios: [{ id: "s", name: "S", chapters: [chapter] }],
      }).success;
    expect(parse(stay)).toBe(true);
    expect(parse({ id: "s", kind: "stationaer" })).toBe(false);
  });
});

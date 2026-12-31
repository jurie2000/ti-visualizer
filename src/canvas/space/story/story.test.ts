import { describe, expect, it } from "vitest";
import { hasHelipad } from "../../../engine/plan/houses";
import { spaceGap, spaceOf } from "../../../engine/plan/space";
import { wayOf } from "../../../engine/plan/street";
import { loadCatalog, type Chapter } from "../../../schema";
import { GROUND } from "../landscape/ground";
import { roadOf, siteOf } from "../site";
import { pathsOf, poseOf, walksOf, type Walk } from "./story";

const catalog = loadCatalog();
const setup = (id: string, change: { zones?: [] } = {}) => {
  const preset = catalog.presets.find((p) => p.id === id);
  if (!preset) throw new Error(id);
  const topology = { ...preset.topology, ...change };
  const site = siteOf(topology, catalog);
  const street = roadOf(site, topology.zones);
  const flat = spaceOf(topology.zones, 0);
  const paths = pathsOf({
    topology,
    houses: site.houses,
    at: spaceOf(topology.zones, spaceGap(topology.zones)),
    street,
    wayOf: (h) => street && wayOf(h, flat, street),
    pads: site.houses.filter((h) => hasHelipad(h, site.facilities.get(h.id))),
  });
  const walks = (chapters: Chapter[], at: number, card = false) =>
    walksOf(chapters, at, paths, () => card);
  const stand = (node: string) => {
    const place = paths.placeOf(node);
    if (!place) throw new Error(node);
    return paths.raise(place.stand);
  };
  return { walks, stand };
};
const at = (node: string, along = true): Chapter => ({
  id: `${node}${String(along)}`,
  kind: "aktion",
  node,
  action: "a",
  along,
});
const rtw: Chapter = { id: "r", kind: "rettungswagen" };
const heli: Chapter = { id: "hub", kind: "hubschrauber" };
const zufuss: Chapter = { id: "z", kind: "zufuss" };
const heim: Chapter = { id: "h", kind: "heimweg" };
const end = (w: Walk | undefined) => w?.legs.at(-1)?.at(-1);
const start = (w: Walk | undefined) => w?.legs[0]?.[0];

describe("[R-19] Wege der Figuren", () => {
  const { walks, stand } = setup("klinikum");

  it("der Rettungswagen hält an der Straße, die Trage kommt bis zum Arbeitsplatz", () => {
    const [kommt, faehrt, trage] = walks([rtw, at("na_pc")], 0);
    expect([kommt?.who, faehrt?.who, trage?.who]).toEqual([
      "wagen",
      "wagen",
      "trage",
    ]);
    expect(start(trage)?.up).toBe(GROUND);
    expect(end(trage)).toEqual(stand("na_pc"));
    if (!kommt || !trage) return;
    // Erst wenn der Wagen steht, ist die Trage zu sehen
    expect(poseOf(trage, 0.1)).toBeUndefined();
    expect(poseOf(kommt, 0.1)?.moving).toBe(true);
    expect(poseOf(kommt, 0.5)).toBeUndefined();
  });

  it("geht ins andere Stockwerk und kommt genau dort an", () => {
    const [weg] = walks([zufuss, at("na_pc"), at("rad_pc")], 2);
    expect(weg?.legs).toHaveLength(2);
    expect(start(weg)).toEqual(stand("na_pc"));
    if (!weg) return;
    expect(poseOf(weg, 1)).toMatchObject({
      ...stand("rad_pc"),
      moving: false,
      size: 1,
    });
    const sizes = Array.from({ length: 50 }, (_, i) => poseOf(weg, i / 50)).map(
      (p) => p?.size ?? 0,
    );
    expect(Math.min(...sizes)).toBeLessThan(0.5);
  });

  it("bleibt am selben Arbeitsplatz stehen", () => {
    const [weg, ...rest] = walks([zufuss, at("na_pc"), at("na_pc")], 2);
    expect(rest).toEqual([]);
    expect(weg && poseOf(weg, 0)).toMatchObject(stand("na_pc"));
  });

  it("jemand bringt die Karte, wenn der Patient zurückbleibt", () => {
    const story = [rtw, at("na_pc"), at("pa_pc", false)];
    const [bett, bote] = walks(story, 2, true);
    expect(bett?.who).toBe("bett");
    expect(end(bett)).toEqual(stand("na_pc"));
    expect(bote?.who).toBe("bote");
    expect(end(bote)).toEqual(stand("pa_pc"));
    expect(walks(story, 2, false).map((w) => w.who)).toEqual(["bett"]);
  });

  it("nach Hause geht es über die Straße aus dem Bild", () => {
    const [weg] = walks([rtw, at("na_pc"), heim], 2);
    expect(start(weg)).toEqual(stand("na_pc"));
    expect(end(weg)?.up).toBe(GROUND);
    expect(weg && poseOf(weg, 1)).toBeUndefined();
    expect(walks([rtw, at("na_pc"), heim, at("na_pc", false)], 3)).toEqual([]);
  });

  it("ohne Ziel bleibt die Szene leer", () => {
    expect(walks([rtw], 0)).toEqual([]);
    expect(walks([heim], 0)).toEqual([]);
    expect(walks([at("weg")], 0)).toEqual([]);
    expect(walks([], 0)).toEqual([]);
  });

  it("zwischen zwei Häusern führt der Weg über die Straße", () => {
    const mvz = setup("mvz-cloud");
    const [weg] = mvz.walks([zufuss, at("pc1"), at("pc2")], 2);
    expect(weg?.legs).toHaveLength(3);
    expect(weg?.legs[1]?.every((p) => p.up === GROUND)).toBe(true);
    expect(end(weg)).toEqual(mvz.stand("pc2"));
  });

  it("ohne Häuser steht der Patient am Gerät", () => {
    const flach = setup("mvz-cloud", { zones: [] });
    expect(flach.walks([zufuss, at("pc1")], 0)).toEqual([]);
    const [weg] = flach.walks([at("pc1"), at("pc2")], 1);
    expect(weg && poseOf(weg, 1)).toMatchObject(flach.stand("pc2"));
  });
});

describe("[S-6] Hubschrauber (#568)", () => {
  const { walks, stand } = setup("klinikum");

  it("landet auf dem Dach, die Trage geht erst danach zum Aufzug, dann fliegt er ab", () => {
    const [flug, trage] = walks([heli, at("na_pc")], 0);
    expect([flug?.who, trage?.who]).toEqual(["heli", "trage"]);
    const pad = start(flug);
    if (!flug || !trage || !pad) throw new Error("Weg fehlt");
    expect(pad.up).toBeGreaterThan(400);
    expect(poseOf(flug, 0)?.up).toBeGreaterThan(pad.up + 800);
    expect(poseOf(trage, 0.4)).toBeUndefined();
    const parked = poseOf(flug, trage.from);
    expect(parked?.x).toBeCloseTo(pad.x);
    expect(parked?.y).toBeCloseTo(pad.y);
    expect(parked).toMatchObject({ up: pad.up, power: 0 });
    expect(poseOf(flug, trage.to)?.up).toBe(pad.up);
    expect(poseOf(flug, 0.99)?.up).toBeGreaterThan(pad.up + 800);
    // Bei reduzierter Bewegung ist er schon wieder weg
    expect(poseOf(flug, 1)).toBeUndefined();
    expect(poseOf(trage, 1)).toBeUndefined();
  });

  it("im nächsten Kapitel kommt der Patient mit dem Aufzug auf der Station an", () => {
    const [weg, ...rest] = walks([heli, at("rad_pc"), at("na_pc")], 1);
    expect(rest).toEqual([]);
    expect(weg?.who).toBe("trage");
    expect(weg?.legs).toHaveLength(1);
    expect(start(weg)?.up).toBe(stand("rad_pc").up);
    expect(end(weg)).toEqual(stand("rad_pc"));
    expect(walks([heli, at("rad_pc"), at("na_pc")], 2)[0]?.who).toBe("bett");
  });

  it("ohne Klinik mit Landeplatz gibt es keinen Flug", () => {
    expect(setup("mvz-cloud").walks([heli, at("pc1")], 0)).toEqual([]);
  });
});

describe("[S-8] stationäre Aufnahme", () => {
  const { walks, stand } = setup("klinikum");
  const stay: Chapter = { id: "s", kind: "stationaer", room: "z-pat" };

  it("der Patient wird ins Zimmer gefahren und bleibt dort", () => {
    const [bett] = walks([rtw, at("na_pc"), stay], 2);
    expect(bett?.who).toBe("bett");
    expect(start(bett)).toEqual(stand("na_pc"));
    expect(end(bett)).toEqual(stand("z-pat"));
    expect(bett && poseOf(bett, 1)).toMatchObject(stand("z-pat"));
    const [bleibt] = walks([rtw, at("na_pc"), stay, at("pa_pc", false)], 3);
    expect(end(bleibt)).toEqual(stand("z-pat"));
  });

  it("ist das Zimmer das einzige Ziel, kommt die Trage dorthin", () => {
    const trage = walks([rtw, stay], 0).find((w) => w.who === "trage");
    expect(end(trage)).toEqual(stand("z-pat"));
  });

  it("nach dem Hubschrauber geht es vom Dach ins Zimmer", () => {
    const [trage] = walks([heli, stay], 1);
    expect(trage?.who).toBe("trage");
    expect(end(trage)).toEqual(stand("z-pat"));
  });
});

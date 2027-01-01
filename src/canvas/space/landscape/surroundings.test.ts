import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { STOREY, housesOf } from "../../../engine/plan/houses";
import { spaceOf } from "../../../engine/plan/space";
import { printOf, wayOf } from "../../../engine/plan/street";
import { loadCatalog, type Facility, type Topology } from "../../../schema";
import { serviceOf, serviceShape } from "../devices";
import { buildGround, sitesOf } from "./ground";
import { buildLife, LANE } from "./life";
import {
  coreOf,
  freeSpot,
  lotsOf,
  pointOn,
  roadsOf,
  toRoads,
  type Style,
} from "./roads";
import { buildScenery } from "./scenery";
import { buildShell } from "../shell";
import { roadOf, siteOf } from "../site";
import { heightOf } from "./terrain";
import { withoutDataCentre } from "../../../test/withoutDataCentre";

const catalog = loadCatalog();
const preset = (id: string): Topology => {
  const found = catalog.presets.find((p) => p.id === id);
  if (!found) throw new Error(id);
  return found.topology;
};
const meshes = (root: THREE.Object3D) => {
  const list: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) list.push(o as THREE.Mesh);
  });
  return list;
};

describe("[R-15] Hülle der Häuser", () => {
  const { zones } = preset("krankenhaus");
  const [house] = housesOf(zones);
  if (!house) throw new Error("Haus fehlt");
  const shell = (facility: Facility, shut: boolean) => {
    const closed = new Set(shut ? [house.id] : []);
    return buildShell({
      houses: [{ house, facility, door: 2 }],
      closed,
      at: spaceOf(zones, 300, closed),
    });
  };
  const height = (root: THREE.Object3D) => new THREE.Box3().setFromObject(root);

  it("geschlossen reicht das Haus vom Boden bis zum Dach, das Untergeschoss fehlt", () => {
    for (const facility of ["praxis", "klinik", "rechenzentrum"] as const) {
      const { min, max } = height(shell(facility, true).group);
      expect(min.y).toBeGreaterThan(-STOREY / 2);
      expect(max.y).toBeGreaterThan(STOREY * 2);
    }
  });

  it("offen sinken nur die Wände zur Kamera, von der anderen Seite die anderen", () => {
    const { group, sink } = shell("klinik", false);
    const { x, z } = height(group).getCenter(new THREE.Vector3());
    const camera = new THREE.PerspectiveCamera();
    const low = () =>
      new Set(meshes(group).filter((m) => m.scale.y < 0.5 || !m.visible));
    camera.position.set(x, 2000, z + 9000);
    expect(sink(camera)).toBe(true);
    const front = low();
    expect(front.size).toBeGreaterThan(0);
    expect(sink(camera)).toBe(false);
    camera.position.set(x, 2000, z - 9000);
    expect(sink(camera)).toBe(true);
    expect(low().size).toBeGreaterThan(0);
    for (const m of low()) expect(front.has(m)).toBe(false);
  });
});

describe("[R-17] Dienste", () => {
  it("stehen außerhalb der Häuser als Gebäude, Geräte vor Ort nicht", () => {
    const { services, devices } = siteOf(
      withoutDataCentre(preset("klinikum")),
      catalog,
    );
    expect(services.size).toBeGreaterThan(5);
    const sites = sitesOf(devices);
    const biggest = Math.max(...sites.map((s) => s.length));
    expect(sites.find((s) => s.length === biggest)?.[0]?.site).toBe("ti");
    expect(serviceOf("pc", "computer")).toBeUndefined();
    expect(serviceOf("kimcm", "primary")).toBeUndefined();
  });

  it("Netz, Zugang und Fachdienst sind verschieden gebaut und so hoch wie angegeben", () => {
    for (const [type, category, form] of [
      ["zentral", "zentral", "tower"],
      ["gateway", "network", "gate"],
      ["erp", "service", "office"],
      ["kk", "versicherte", "office"],
    ] as const) {
      const service = serviceOf(type, category);
      expect(service?.form).toBe(form);
      if (!service) continue;
      const shape = serviceShape(service);
      shape.computeBoundingBox();
      expect(shape.boundingBox?.max.y).toBeGreaterThanOrEqual(service.height);
    }
  });
});

describe("Gelände und Umgebung", () => {
  const pen = {
    fillRect: vi.fn(),
    save: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    restore: vi.fn(),
  };
  // jsdom kann nicht malen
  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      pen as unknown as CanvasRenderingContext2D &
        WebGLRenderingContext &
        WebGL2RenderingContext &
        ImageBitmapRenderingContext &
        GPUCanvasContext,
    );
  });
  afterAll(() => {
    vi.restoreAllMocks();
  });

  const model = (id: string) => {
    const topology = preset(id);
    const site = siteOf(topology, catalog);
    const street = roadOf(site, topology.zones);
    const at = spaceOf(topology.zones, 0);
    const ways = street ? site.houses.map((h) => wayOf(h, at, street)) : [];
    return {
      site,
      at,
      street,
      ways,
      prints: site.houses.map((h) => printOf(h, at, 120)),
      devices: site.devices,
      lines: [],
      middle: { x: 1000, y: 500 },
      bare: false,
    };
  };

  it("[R-16] die Flächen liegen in fester Reihenfolge übereinander und blenden nichts Gebautes aus", () => {
    const m = model("mvz-cloud");
    const ground = buildGround({
      ...m,
      houses: m.site.houses.map((house, i) => ({ house, way: m.ways[i] })),
      radius: 2000,
    });
    const flat = meshes(ground).filter(
      (o) => (o.material as THREE.Material).transparent,
    );
    const order = flat.map((o) => o.renderOrder);
    expect(order).toEqual(order.toSorted((a, b) => a - b));
    expect(new Set(order).size).toBe(order.length);
    expect(Math.max(...order)).toBeLessThan(0);
  });

  it("[R-16] ohne Häuser gibt es keine Straße", () => {
    expect(model("praxis-parallel").street).toBeUndefined();
  });

  const styles: Style[] = ["land", "ort", "stadt", "berge"];
  const REACH = 7500;
  const plan = (id: string, style: Style) => {
    const m = model(id);
    const roads = roadsOf(m, style, REACH);
    return { m, roads, lots: lotsOf(m, style, roads, REACH) };
  };

  it("[R-16] mit Umgebung fehlen eigene Wiese und Fahrbahn", () => {
    const m = model("mvz-cloud");
    const houses = m.site.houses.map((house, i) => ({ house, way: m.ways[i] }));
    const count = (bare: boolean) =>
      buildGround({ ...m, houses, radius: 2000, bare }).children.length;
    expect(count(false) - count(true)).toBe(4);
  });

  it.each(styles)(
    "[R-21] %s: Straßen hängen zusammen, jedes Haus hat eine Zufahrt, nichts steht auf Eigenem (#565)",
    (style) => {
      const { m, roads, lots } = plan("mvz-cloud", style);
      const free = freeSpot(m);
      const joined = new Set([roads.find((r) => r.main)?.a]);
      for (const c of joined)
        for (const { a, b } of c?.roads ?? []) joined.add(a).add(b);
      for (const r of roads) {
        expect(joined.has(r.a) && joined.has(r.b)).toBe(true);
        if (r.main) continue;
        for (let s = 90; s < r.length; s += 60)
          expect(free(pointOn(r, s), 150)).toBe(true);
      }
      expect(lots.length).toBeGreaterThan(3);
      for (const l of lots) {
        expect(toRoads(roads, l.foot)).toBeLessThan(1);
        expect(toRoads(roads, l)).toBeGreaterThan(110);
        expect(free(l, 130)).toBe(true);
      }
    },
  );

  it("[R-21] Stadt, Ort und Ländlich unterscheiden sich in Häusern und Straßen (#565)", () => {
    const [land, ort, stadt] = (["land", "ort", "stadt"] as const).map((s) =>
      plan("klinikum", s),
    );
    if (!land || !ort || !stadt) throw new Error("Umgebung fehlt");
    expect(ort.lots.length).toBeGreaterThan(land.lots.length);
    expect(stadt.lots.length).toBeGreaterThan(ort.lots.length * 2);
    expect(ort.roads.length).toBeGreaterThan(land.roads.length);
    expect(stadt.roads.length).toBeGreaterThan(ort.roads.length);
  });

  it("[R-22] eben unter Eigenem und an Straßen, Berge höher, nichts verdeckt das Haus (#566)", () => {
    const top = Object.fromEntries(
      styles.map((style) => {
        const { m, roads } = plan("klinikum", style);
        const height = heightOf(m, style, roads);
        const core = coreOf(m);
        const { x, y } = {
          x: (core.l + core.r) / 2,
          y: (core.t + core.b) / 2,
        };
        expect(height({ x, y })).toBe(0);
        for (const r of roads)
          for (let s = 0; s < r.length; s += 300)
            expect(height(pointOn(r, s, 60))).toBe(0);
        let max = 0;
        for (let dx = -REACH; dx < REACH; dx += 250)
          for (let dy = -REACH; dy < REACH; dy += 250) {
            const h = height({ x: x + dx, y: y + dy });
            max = Math.max(max, h);
            // Der Blick endet bei etwa 13 Grad über dem Boden (R-1)
            if (dy > 0 && Math.abs(dx) < 1500)
              expect(h).toBeLessThan(Math.max(dy, 1) * 0.42);
          }
        return [style, max];
      }),
    );
    expect(top["land"]).toBeGreaterThan(150);
    expect(top["berge"]).toBeGreaterThan(3 * (top["land"] ?? 0));
  });

  it("[R-23] Autos fahren rechts auf Straßen, halten Abstand und machen dem Rettungswagen Platz (#567)", () => {
    const { m, roads, lots } = plan("klinikum", "stadt");
    const { cars, move } = buildLife(m, "stadt", roads, lots, m.middle, REACH);
    let moved = 0;
    for (let i = 0; i < 3000; i++) {
      const before = cars.map(({ x, y }) => ({ x, y }));
      move(0.033);
      cars.forEach((c, k) => {
        const p = before[k] ?? c;
        moved += Math.min(Math.hypot(c.x - p.x, c.y - p.y), 20);
        expect(toRoads(roads, c)).toBeLessThan(59);
      });
      for (const a of cars)
        for (const b of cars)
          if (a !== b && a.road === b.road && a.ahead === b.ahead && a.s < b.s)
            expect(b.s - a.s).toBeGreaterThan(40);
    }
    expect(moved).toBeGreaterThan(20_000);
    const car = cars.find((c) => c.road.main);
    if (!car) throw new Error("Kein Auto auf der Hauptstraße");
    expect(car.side).toBeCloseTo(LANE);
    const siren = { x: car.x, y: car.y };
    for (let i = 0; i < 90; i++) move(0.033, { siren, busy: true });
    expect(car.speed).toBeLessThan(1);
    expect(car.side).toBeGreaterThan(55);
  });

  it("[R-24] der Himmel beginnt am Rand des Geländes, von oben ist keiner zu sehen (#666)", () => {
    const { group } = buildScenery(model("klinikum"), "ort");
    const sky = group.getObjectByName("sky") as THREE.Mesh;
    const { horizon } = (sky.material as THREE.ShaderMaterial).uniforms;
    const camera = new THREE.PerspectiveCamera(28, 1.6, 20, 60_000);
    const renderer = {
      getSize: (v: THREE.Vector2) => v.set(1440, 900),
      getDrawingBufferSize: (v: THREE.Vector2) => v.set(2880, 1800),
    } as unknown as THREE.WebGLRenderer;
    const look = (y: number, z: number) => {
      camera.position.set(1000, y, z);
      camera.lookAt(1000, 0, 500);
      camera.updateMatrixWorld();
      sky.onBeforeRender(
        renderer,
        new THREE.Scene(),
        camera,
        sky.geometry,
        sky.material as THREE.Material,
        group,
      );
      return horizon?.value as number;
    };
    const flat = look(2000, 9000);
    expect(flat).toBeGreaterThan(0);
    expect(flat).toBeLessThan(900);
    expect(look(9000, 600)).toBeGreaterThan(900);
  });

  it.each(styles)(
    "[R-24] %s: Wolken stehen weit hinten unter dem flachsten Blick und ziehen (#666)",
    (style) => {
      const m = model("klinikum");
      const { group, move } = buildScenery(m, style);
      const clouds = group.getObjectByName("clouds") as THREE.InstancedMesh;
      const core = coreOf(m);
      const half = Math.hypot(core.r - core.l, core.b - core.t) / 2;
      const at = new THREE.Matrix4();
      const place = new THREE.Vector3();
      const size = new THREE.Vector3();
      expect(clouds.count).toBeGreaterThan(50);
      for (let i = 0; i < clouds.count; i++) {
        clouds.getMatrixAt(i, at);
        place.setFromMatrixPosition(at);
        size.setFromMatrixScale(at);
        // Der Blick endet bei etwa 13 Grad über dem Boden (R-1)
        const free = Math.hypot(place.x, place.z) - half;
        expect(place.y + size.y).toBeLessThan(free * Math.tan(0.22));
      }
      const before = clouds.rotation.y;
      move(0.1);
      expect(clouds.rotation.y).toBeGreaterThan(before);
    },
  );

  it.each(["praxis-parallel", "leer"])(
    "[R-18] auch ohne Häuser gibt es eine Umgebung: %s",
    (id) => {
      const m =
        id === "leer"
          ? { ...model("praxis-parallel"), devices: [] }
          : model(id);
      for (const style of styles) {
        const { group } = buildScenery(m, style);
        const { min, max } = new THREE.Box3().setFromObject(group);
        expect(Number.isFinite(min.x) && Number.isFinite(max.y)).toBe(true);
      }
    },
  );

  it("[R-18] Pflanzen stehen frei, jedes Mal gleich, auf der Höhe des Geländes", () => {
    const { m, roads } = plan("mvz-cloud", "land");
    const free = freeSpot(m);
    const height = heightOf(m, "land", roads);
    const plants = () =>
      meshes(buildScenery(m, "land").group).flatMap((mesh) =>
        mesh instanceof THREE.InstancedMesh && mesh.frustumCulled
          ? Array.from({ length: mesh.count }, (_, i) => {
              const at = new THREE.Matrix4();
              mesh.getMatrixAt(i, at);
              return new THREE.Vector3().setFromMatrixPosition(at);
            })
          : [],
      );
    const list = plants();
    expect(list.length).toBeGreaterThan(500);
    for (const p of list) {
      const spot = { x: p.x, y: p.z };
      expect(free(spot, 60)).toBe(true);
      expect(toRoads(roads, spot)).toBeGreaterThan(100);
      expect(Math.abs(p.y - height(spot))).toBeLessThan(6);
    }
    expect(plants()).toEqual(list);
    const [print] = m.prints;
    if (print)
      expect(free({ x: print.l + 10, y: print.t + 10 }, 95)).toBe(false);
  });
});

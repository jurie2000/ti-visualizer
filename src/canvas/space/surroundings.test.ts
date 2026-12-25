import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { STOREY, housesOf } from "../../engine/houses";
import { spaceOf } from "../../engine/space";
import { printOf, wayOf } from "../../engine/street";
import { loadCatalog, type Facility, type Topology } from "../../schema";
import { serviceOf, serviceShape } from "./devices";
import { buildGround, sitesOf } from "./ground";
import { buildScenery, freeSpot } from "./scenery";
import { buildShell } from "./shell";
import { roadOf, siteOf } from "./site";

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
    const { services, devices } = siteOf(preset("klinikum"), catalog);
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

describe("Gelände und Kulisse", () => {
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

  it("[R-18] Pflanzen und Nachbarhäuser stehen frei, jedes Mal gleich", () => {
    const m = model("mvz-cloud");
    const free = freeSpot(m);
    const scene = buildScenery(m);
    const at = new THREE.Matrix4();
    let plants = 0;
    for (const mesh of meshes(scene)) {
      if (!(mesh instanceof THREE.InstancedMesh)) {
        expect(free({ x: mesh.position.x, y: mesh.position.z }, 200)).toBe(
          true,
        );
        continue;
      }
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, at);
        const p = new THREE.Vector3().setFromMatrixPosition(at);
        expect(free({ x: p.x, y: p.z }, 95)).toBe(true);
        plants++;
      }
    }
    expect(plants).toBeGreaterThan(100);
    expect(meshes(buildScenery(m))).toHaveLength(meshes(scene).length);
    const [print] = m.prints;
    if (print)
      expect(free({ x: print.l + 10, y: print.t + 10 }, 95)).toBe(false);
  });
});

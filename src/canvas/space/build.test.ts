import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { spaceOf } from "../../engine/space";
import type { Topology } from "../../schema";
import { emptyTopology } from "../../store";
import { buildSpace } from "./build";

const area = { x: 0, y: 0, w: 1000, h: 500 };
const topology: Topology = {
  ...emptyTopology(),
  zones: [
    { id: "eg", kind: "stockwerk", level: 0, tone: "neutral", area },
    {
      id: "og",
      kind: "stockwerk",
      level: 1,
      tone: "neutral",
      area: { ...area, y: 600 },
    },
    {
      id: "raum",
      kind: "raum",
      tone: "sage",
      area: { x: 0, y: 600, w: 400, h: 300 },
      door: { side: "top", at: "start" },
    },
  ],
  nodes: [{ id: "pc", type: "pc", position: { x: 100, y: 700 }, fault: false }],
};
const parts = (id: string, weight: (id: string) => number = () => 1) =>
  buildSpace({
    topology,
    at: spaceOf(topology.zones, 300),
    category: () => "computer",
    weight,
  }).children.filter(
    (o): o is THREE.Mesh<THREE.BufferGeometry, THREE.Material> =>
      o.userData["id"] === id,
  );

describe("3D-Szene", () => {
  it("[R-2] stapelt Stockwerke samt Geräten über dem Erdgeschoss", () => {
    const [eg, og] = [parts("eg")[0], parts("og")[0]];
    expect(og?.position.y).toBe((eg?.position.y ?? 0) + 300);
    expect([og?.position.x, og?.position.z]).toEqual([500, 250]);
    expect(parts("pc")[0]?.position.y).toBeGreaterThan(300);
  });

  it("[R-3, R-4] ein Raum hat vier von innen sichtbare Wände, eine mit Tür", () => {
    const walls = parts("raum").filter(
      (m) => m.geometry instanceof THREE.PlaneGeometry,
    );
    // drei ganze Wände, die mit der Tür in drei Stücken
    expect(walls).toHaveLength(6);
    for (const w of walls) {
      expect(w.material.side).toBe(THREE.FrontSide);
      // Die sichtbare Seite zeigt zur Raummitte
      const front = new THREE.Vector3(0, 0, 1).applyEuler(w.rotation);
      const inward = new THREE.Vector3(200, w.position.y, 150).sub(w.position);
      expect(front.dot(inward)).toBeGreaterThan(0);
    }
  });

  it("[R-5] Blasses ist durchsichtig, Ausgeblendetes fehlt", () => {
    expect(parts("pc", () => 0.2)[0]?.material).toMatchObject({
      opacity: 0.2,
      transparent: true,
    });
    expect(parts("raum", () => 0)).toEqual([]);
  });
});

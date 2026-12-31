import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { spaceOf } from "../../engine/plan/space";
import { loadCatalog, type Topology } from "../../schema";
import { emptyTopology } from "../../store";
import { buildCables, cableRoutes, dashed } from "./cables";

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
  ],
  nodes: [
    { id: "pc", type: "pc", position: { x: 100, y: 700 }, fault: false },
    { id: "sw", type: "switch", position: { x: 500, y: 100 }, fault: false },
  ],
  edges: [
    {
      id: "e",
      ends: [
        { node: "pc", port: "lan" },
        { node: "sw", port: "lan" },
      ],
      fault: false,
      waypoints: [{ x: 3000, y: 3000 }],
    },
  ],
};
const routes = () =>
  cableRoutes(topology, loadCatalog(), spaceOf(topology.zones, 300));
const opacity = (weight: (id: string) => number) =>
  (
    buildCables(routes(), weight).children[0] as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.Material
    >
  ).material.opacity;

describe("[R-6] Kabel in der 3D-Ansicht", () => {
  it("wechseln das Stockwerk senkrecht im Steigschacht", () => {
    const points = routes()[0]?.points ?? [];
    expect(points[0]?.y).toBe((points.at(-1)?.y ?? 0) + 300);
    const steep = points.filter((p, i) => {
      const next = points[i + 1];
      return next && next.y !== p.y;
    });
    expect(steep).toHaveLength(1);
    const from = points.indexOf(steep[0] ?? new THREE.Vector3());
    expect(points[from + 1]?.x).toBe(points[from]?.x);
    expect(points[from + 1]?.z).toBe(points[from]?.z);
    // Gelenkpunkte aus dem Plan führen nicht aus dem Gebäude
    expect(Math.max(...points.map((p) => p.x))).toBeLessThan(1000);
  });

  it("bleiben kräftig, wenn ein Ende gewählt ist, und blass zu Ausgeblendetem", () => {
    expect(opacity((id) => (id === "pc" ? 1 : 0.2))).toBe(1);
    expect(opacity((id) => (id === "pc" ? 1 : 0))).toBe(0.2);
    expect(buildCables(routes(), () => 0).children).toEqual([]);
  });

  it("behalten ihre Strichart über Ecken hinweg", () => {
    const line = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(5, 0, 0),
      new THREE.Vector3(5, 0, 5),
    ];
    expect(dashed(line, [6, 2])).toEqual([
      0, 0, 0, 5, 0, 0, 5, 0, 0, 5, 0, 1, 5, 0, 3, 5, 0, 5,
    ]);
    expect(dashed(line, [])).toEqual([0, 0, 0, 5, 0, 0, 5, 0, 0, 5, 0, 5]);
  });
});

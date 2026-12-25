import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Print, Street, Way } from "../../engine/street";
import type { Point } from "../../schema";
import { colorOf } from "./build";
import { box } from "./devices";
import { GROUND } from "./ground";
import { isDark } from "./palette";

/** Fester Zufall je Stelle: dieselbe Topologie zeigt immer dieselbe Kulisse. */
const hash = (a: number, b: number, k = 0) => {
  const v = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43_758.5453;
  return v - Math.floor(v);
};

/** Weiche Flecken, damit Pflanzen in Gruppen stehen. */
const patch = (x: number, y: number) => {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const { lerp, smoothstep } = THREE.MathUtils;
  const [u, v] = [smoothstep(x - i, 0, 1), smoothstep(y - j, 0, 1)];
  const at = (di: number, dj: number) => hash(i + di, j + dj, 9);
  return lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), v);
};

const ball = (r: number, x: number, y: number, z: number, squash = 1) =>
  new THREE.IcosahedronGeometry(r, 1).scale(1, squash, 1).translate(x, y, z);

/** Stamm und Krone je Pflanzenart. */
const PLANTS = {
  tree: () => [
    new THREE.CylinderGeometry(7, 9, 62, 6).translate(0, 31, 0),
    mergeGeometries([ball(46, 0, 100, 0, 1.15), ball(30, 27, 82, 12)]),
  ],
  fir: () => [
    new THREE.CylinderGeometry(6, 8, 34, 6).translate(0, 17, 0),
    mergeGeometries([
      new THREE.ConeGeometry(42, 90, 7).translate(0, 72, 0),
      new THREE.ConeGeometry(31, 74, 7).translate(0, 118, 0),
    ]),
  ],
  bush: () => [
    new THREE.CylinderGeometry(3, 3, 6, 5).translate(0, 3, 0),
    mergeGeometries([ball(24, 0, 16, 0, 0.75), ball(17, 22, 11, 8, 0.75)]),
  ],
};
type Plant = keyof typeof PLANTS;

export interface SceneryModel {
  prints: readonly Print[];
  street: Street | undefined;
  ways: readonly Way[];
  /** Stellen der Geräte im Freien. */
  devices: readonly Point[];
  /** Kabel als Linienzüge im Grundriss. */
  lines: readonly (readonly Point[])[];
  middle: Point;
}

/** Abstand eines Punkts zu einer Strecke. */
const farFrom = (p: Point, a: Point, b: Point) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const along =
    ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1);
  const k = THREE.MathUtils.clamp(along, 0, 1);
  return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
};

/** `true`, wo um einen Punkt `margin` weit nichts steht, liegt oder fährt (R-18). */
export const freeSpot =
  ({ prints, street, ways, devices, lines }: SceneryModel) =>
  (p: Point, margin: number) =>
    !prints.some(
      ({ l, r, t, b }) =>
        p.x > l - margin &&
        p.x < r + margin &&
        p.y > t - margin &&
        p.y < b + margin,
    ) &&
    !(
      street &&
      Math.abs((street.along === "x" ? p.y : p.x) - street.pos) < margin + 70
    ) &&
    !devices.some((d) => Math.hypot(d.x - p.x, d.y - p.y) < margin + 130) &&
    ![...ways.map((w) => w.path), ...lines].some((line) =>
      line.slice(1).some((b, i) => farFrom(p, line[i] ?? b, b) < margin + 30),
    );

const CELL = 150;
const REACH = 3300;

/** Bäume, Büsche und blasse Nachbarhäuser, nur während der Simulation (R-18). */
export function buildScenery(model: SceneryModel): THREE.Group {
  const group = new THREE.Group();
  group.position.y = GROUND;
  const free = freeSpot(model);
  const { middle, prints, street, devices } = model;
  const dark = isDark();
  // Vor allem anderen stehen nur Büsche: beim ersten Blick soll nichts verdecken
  const front = Math.max(...prints.map((p) => p.b), ...devices.map((d) => d.y));
  const paint = (color: number) => new THREE.MeshLambertMaterial({ color });

  const spots: Record<Plant, THREE.Matrix4[]> = { tree: [], fir: [], bush: [] };
  // Auf dem Raster des Plans, damit Pflanzen beim Verschieben eines Hauses stehen bleiben
  const [ci, cj] = [middle.x, middle.y].map((v) => Math.round(v / CELL));
  const n = Math.ceil(REACH / CELL);
  for (let i = (ci ?? 0) - n; i <= (ci ?? 0) + n; i++)
    for (let j = (cj ?? 0) - n; j <= (cj ?? 0) + n; j++) {
      const p = {
        x: (i + 0.15 + hash(i, j) * 0.7) * CELL,
        y: (j + 0.15 + hash(i, j, 1) * 0.7) * CELL,
      };
      if (Math.hypot(p.x - middle.x, p.y - middle.y) > REACH) continue;
      const dense = patch(p.x / 900, p.y / 900) * 0.75 + hash(i, j, 2) * 0.45;
      if (dense < 0.68 || !free(p, 95)) continue;
      // Neben Häusern nur Büsche, Bäume verdeckten den Einblick
      const near = prints.some(
        ({ l, r, t, b }) =>
          p.x > l - 330 && p.x < r + 330 && p.y > t - 330 && p.y < b + 330,
      );
      const kind =
        near || p.y > front || hash(i, j, 3) < 0.2
          ? "bush"
          : patch(p.x / 1500 + 40, p.y / 1500) > 0.6
            ? "fir"
            : "tree";
      const size = 0.75 + hash(i, j, 4) * 0.55;
      spots[kind].push(
        new THREE.Matrix4()
          .makeRotationY(p.x)
          .scale(new THREE.Vector3(size, size, size))
          .setPosition(p.x, 0, p.y),
      );
    }
  const crown: Record<Plant, number> = dark
    ? { tree: 0x5c6e48, fir: 0x44583f, bush: 0x5c6e48 }
    : { tree: 0x8fa073, fir: 0x74906b, bush: 0x8fa073 };
  for (const kind of ["tree", "fir", "bush"] as const)
    PLANTS[kind]().forEach((shape, part) => {
      const mesh = new THREE.InstancedMesh(
        shape,
        paint(part ? crown[kind] : dark ? 0x4a3a2c : 0x8c6f55),
        spots[kind].length,
      );
      spots[kind].forEach((m, i) => {
        mesh.setMatrixAt(i, m);
      });
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    });
  if (!street) return group;

  // Zwei Reihen auf jeder Seite der Straße, ohne Fenster und Namen, nach hinten blasser
  const alongX = street.along === "x";
  const back = colorOf("var(--color-bg)");
  for (let slot = -9; slot <= 11; slot++)
    for (const row of [-2, -1, 1, 2]) {
      if (hash(slot, row, 5) < 0.22) continue;
      const along = slot * 640 + hash(slot, row, 6) * 150;
      const off = Math.abs(row) === 1 ? 400 : 1150 + hash(slot, row, 7) * 200;
      const across = street.pos + Math.sign(row) * off;
      const [x, y] = alongX ? [along, across] : [across, along];
      const w = 330 + hash(slot, row, 8) * 170;
      const d = 240 + hash(slot, row, 9) * 60;
      const h = 125 + Math.floor(hash(slot, row, 10) * 1.6) * 95;
      const far = Math.hypot(x - middle.x, y - middle.y);
      const corners = [
        [0, 0],
        [-w, -d],
        [w, -d],
        [w, d],
        [-w, d],
      ].map(([dx = 0, dy = 0]) => ({
        x: x + (alongX ? dx : dy) / 2,
        y: y + (alongX ? dy : dx) / 2,
      }));
      const clear =
        corners.every((c) => free(c, 200)) &&
        !prints.some(
          ({ l, r, t, b }) =>
            x > l - 620 && x < r + 620 && y > t - 620 && y < b + 620,
        );
      if (far > 5200 || y > front || !clear) continue;
      const roof = new THREE.ExtrudeGeometry(
        new THREE.Shape([
          new THREE.Vector2(-d / 2 - 14, 0),
          new THREE.Vector2(d / 2 + 14, 0),
          new THREE.Vector2(0, d * 0.36),
        ]),
        { depth: w + 24, bevelEnabled: false },
      )
        .translate(0, h, -w / 2 - 12)
        .rotateY(Math.PI / 2);
      const [wall, tile] = [
        paint(dark ? 0x46453c : 0xe6e2cd),
        paint(dark ? 0x3b3a33 : 0xcfc8ae),
      ];
      for (const [shape, material] of [
        [box(w, h, d), wall],
        [roof, tile],
      ] as const) {
        material.color.lerp(back, Math.min(far / 6000, 0.8));
        const mesh = new THREE.Mesh<THREE.BufferGeometry>(shape, material);
        mesh.position.set(x, 0, y);
        mesh.rotation.y = alongX ? 0 : Math.PI / 2;
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
      }
    }
  return group;
}

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rotate, type Spot } from "../../engine/space";
import type { House } from "../../engine/houses";
import type { Street, Way } from "../../engine/street";
import { middleOf } from "../../engine/zones";
import type { Point } from "../../schema";
import { ACCESS_SIZE } from "../../engine/sizes";
import { colorOf, SLAB } from "./build";
import { box } from "./devices";
import { isDark } from "./palette";

/** Höhe der Wiese: die Bodenplatten der Erdgeschosse liegen darauf. */
export const GROUND = -SLAB - 3;

/** Gerät außerhalb der Häuser; `ti` steht auf dem Gelände der TI, `alone` für sich. */
export interface Outdoor extends Point {
  id: string;
  site: "ti" | "alone" | "local";
}

export interface GroundModel {
  houses: readonly { house: House; way: Way | undefined }[];
  street: Street | undefined;
  at: (p: Point) => Spot;
  devices: readonly Outdoor[];
  /** Mitte und Radius von allem, was gebaut ist. */
  middle: Point;
  radius: number;
  /** Wiese und Straße kommen schon aus der Umgebung (R-18). */
  bare: boolean;
}

/** Fasst Geräte eines Geländes zusammen, die nah beieinander stehen (R-17). */
export function sitesOf(devices: readonly Outdoor[]): Outdoor[][] {
  let sites: Outdoor[][] = [];
  for (const d of devices) {
    const near = sites.filter(
      ([first, ...rest]) =>
        first?.site === d.site &&
        d.site !== "alone" &&
        [first, ...rest].some((o) => Math.hypot(o.x - d.x, o.y - d.y) < 420),
    );
    sites = [...sites.filter((s) => !near.includes(s)), [d, ...near.flat()]];
  }
  return sites;
}

/** Konvexe Hülle um die Geräte mit Rand: Geräte vor Ort bleiben draußen. */
function hullOf(points: readonly Point[]): Point[] {
  const all = points
    .flatMap(({ x, y }) =>
      [-85, 85].flatMap((dx) =>
        [-80, 80].map((dy) => ({ x: x + dx, y: y + dy })),
      ),
    )
    .sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: Point[]) => {
    const kept: Point[] = [];
    for (const p of list) {
      for (;;) {
        const [a, b] = kept.slice(-2);
        if (
          !a ||
          !b ||
          (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0
        )
          break;
        kept.pop();
      }
      kept.push(p);
    }
    return kept.slice(0, -1);
  };
  return [...half(all), ...half(all.toReversed())];
}

/** Wiese, Grundstücke, Straße und Wege (R-16). Alles liegt flach in fester Reihenfolge übereinander und läuft zum Rand aus. */
export function buildGround({
  houses,
  street,
  at,
  devices,
  middle,
  radius,
  bare,
}: GroundModel) {
  const group = new THREE.Group();
  const reach = Math.max(5000, radius * 2.4);
  const color = isDark()
    ? {
        meadow: 0x333c2b,
        lawn: 0x3f4a34,
        kerb: 0x5e574d,
        road: 0x3a3733,
        line: 0x8c8474,
        path: 0x4a443c,
      }
    : {
        meadow: 0xd8d9bc,
        lawn: 0xc8cda8,
        kerb: 0xb9b1a4,
        road: 0xd9d0c1,
        line: 0xfffaf0,
        path: 0xe6dcc8,
      };
  let order = -100;
  /** Legt eine Fläche auf alle bisherigen; `fade` blendet sie zum Rand hin aus. */
  const lay = (
    shape: THREE.BufferGeometry,
    paint: number,
    { x, y }: Point,
    turn = 0,
    fade = false,
  ) => {
    const mesh = new THREE.Mesh(
      shape.rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({
        color: paint,
        transparent: true,
        depthWrite: false,
        vertexColors: fade,
      }),
    );
    if (fade) {
      const at = shape.getAttribute("position");
      const tint = new Float32Array(at.count * 4).fill(1);
      for (let i = 0; i < at.count; i++)
        tint[i * 4 + 3] =
          1 -
          THREE.MathUtils.smoothstep(
            Math.hypot(at.getX(i), at.getZ(i)),
            reach * 0.5,
            reach,
          );
      shape.setAttribute("color", new THREE.BufferAttribute(tint, 4));
    }
    mesh.position.set(x, GROUND, y);
    mesh.rotation.y = -turn;
    mesh.renderOrder = order++;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  /** Rechteck mit runden Ecken. */
  const pad = (w: number, h: number, r: number) => {
    const [a, b] = [w / 2 - r, h / 2 - r];
    const s = new THREE.Shape()
      .absarc(a, b, r, 0, Math.PI / 2)
      .absarc(-a, b, r, Math.PI / 2, Math.PI)
      .absarc(-a, -b, r, Math.PI, Math.PI * 1.5)
      .absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2);
    return new THREE.ShapeGeometry(s, 6);
  };

  if (!bare)
    lay(
      new THREE.RingGeometry(0, reach, 64, 24),
      color.meadow,
      middle,
      0,
      true,
    );
  for (const { house } of houses) {
    const { w, h } = house.ground.area;
    const extra = house.ground.access ? ACCESS_SIZE : 0;
    const m = at(middleOf(house.ground.area));
    const d = rotate({ x: extra / 2, y: 0 }, m.turn);
    lay(
      pad(w + 260 + extra, h + 260, 50),
      color.lawn,
      { x: m.x + d.x, y: m.y + d.y },
      m.turn,
    );
  }
  for (const site of sitesOf(devices)) {
    const [first] = site;
    if (first?.site === "ti" && site.length > 1) {
      const hull = hullOf(site);
      const outline = hull.map((p) => new THREE.Vector2(p.x, -p.y));
      lay(new THREE.ShapeGeometry(new THREE.Shape(outline)), color.path, {
        x: 0,
        y: 0,
      });
      hull.forEach((a, i) => {
        const b = hull[(i + 1) % hull.length] ?? a;
        const edge = new THREE.Mesh(
          box(Math.hypot(b.x - a.x, b.y - a.y) + 8, 14, 8),
          new THREE.MeshLambertMaterial({
            color: colorOf("var(--tiv-edge-vpn)"),
          }),
        );
        edge.position.set((a.x + b.x) / 2, GROUND, (a.y + b.y) / 2);
        edge.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
        edge.castShadow = edge.receiveShadow = true;
        group.add(edge);
      });
      continue;
    }
    const [xs, ys] = [site.map((p) => p.x), site.map((p) => p.y)];
    const [l, r] = [Math.min(...xs), Math.max(...xs)];
    const [t, b] = [Math.min(...ys), Math.max(...ys)];
    lay(pad(r - l + 230, b - t + 220, 60), color.path, {
      x: (l + r) / 2,
      y: (t + b) / 2,
    });
  }
  if (!street) return group;

  const alongX = street.along === "x";
  const spot = alongX
    ? { x: middle.x, y: street.pos }
    : { x: street.pos, y: middle.y };
  const turn = alongX ? 0 : Math.PI / 2;
  // Wege münden unter der Fahrbahn
  const lanes: (() => void)[] = [];
  for (const { way } of houses) {
    if (!way) continue;
    const [door, porch, foot] = way.path;
    const strip = (a: Point, b: Point, wide: number, paint: number) => {
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length > 0)
        lay(
          new THREE.PlaneGeometry(length, wide),
          paint,
          { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          Math.atan2(b.y - a.y, b.x - a.x),
        );
    };
    strip(door, porch, 90, color.path);
    // Weiter weg wird aus dem Weg eine Stichstraße
    const lane = Math.hypot(foot.x - porch.x, foot.y - porch.y) > 320;
    if (!lane) {
      strip(porch, foot, 90, color.path);
      lay(new THREE.CircleGeometry(45, 24), color.path, porch);
      continue;
    }
    strip(porch, foot, 104, color.kerb);
    lay(new THREE.CircleGeometry(82, 32), color.kerb, porch);
    lanes.push(() => {
      strip(porch, foot, 90, color.road);
      lay(new THREE.CircleGeometry(75, 32), color.road, porch);
    });
  }
  const road = (wide: number) =>
    new THREE.PlaneGeometry(reach * 2, wide, 48, 1);
  if (!bare) lay(road(134), color.kerb, spot, turn, true);
  for (const draw of lanes) draw();
  if (bare) return group;
  lay(road(118), color.road, spot, turn, true);
  const dashes: THREE.BufferGeometry[] = [];
  for (let x = -reach * 0.6; x < reach * 0.6; x += 130)
    dashes.push(new THREE.PlaneGeometry(60, 5).translate(x, 0, 0));
  lay(mergeGeometries(dashes), color.line, spot, turn);
  return group;
}

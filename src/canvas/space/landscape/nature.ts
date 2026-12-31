import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Point } from "../../../schema";

/** Fester Zufall je Stelle: dieselbe Topologie zeigt immer dieselbe Umgebung (R-18). */
export const hash = (a: number, b: number, k = 0) => {
  const v = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43_758.5453;
  return v - Math.floor(v);
};

/** Weiche Flecken von 0 bis 1 für Wäldchen und Hügel. */
export const patch = (x: number, y: number, k = 9) => {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const { lerp, smoothstep } = THREE.MathUtils;
  const [u, v] = [smoothstep(x - i, 0, 1), smoothstep(y - j, 0, 1)];
  const at = (di: number, dj: number) => hash(i + di, j + dj, k);
  return lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), v);
};

/** Abstand eines Punkts zu einer Strecke. */
export const farFrom = (p: Point, a: Point, b: Point) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const along =
    ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1);
  const k = THREE.MathUtils.clamp(along, 0, 1);
  return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
};

/** Färbt eine Form je Ecke, so lassen sich verschiedene Farben zu einem Netz verbinden. */
export const tinted = (shape: THREE.BufferGeometry, color: THREE.Color) => {
  const g = shape.index ? shape.toNonIndexed() : shape;
  g.deleteAttribute("uv");
  const n = g.getAttribute("position").count;
  const tint = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) tint.set([color.r, color.g, color.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(tint, 3));
  return g;
};

const ball = (
  r: number,
  x: number,
  y: number,
  z: number,
  squash: number,
  detail: number,
) =>
  new THREE.IcosahedronGeometry(r, detail)
    .scale(1, squash, 1)
    .translate(x, y, z);

/** Stamm und Krone je Pflanzenart, `detail` 0 für ferne Pflanzen. */
export const PLANTS = {
  tree: (detail: number) => [
    new THREE.CylinderGeometry(7, 9, 62, 5, 1, true).translate(0, 31, 0),
    mergeGeometries([
      ball(46, 0, 100, 0, 1.15, detail),
      new THREE.IcosahedronGeometry(30, 0).translate(27, 82, 12),
    ]),
  ],
  fir: () => [
    new THREE.CylinderGeometry(6, 8, 34, 5, 1, true).translate(0, 17, 0),
    mergeGeometries([
      new THREE.ConeGeometry(42, 90, 7).translate(0, 72, 0),
      new THREE.ConeGeometry(31, 74, 7).translate(0, 118, 0),
    ]),
  ],
  bush: (detail: number) => [
    new THREE.CylinderGeometry(3, 3, 6, 5, 1, true).translate(0, 3, 0),
    ball(24, 0, 16, 0, 0.75, detail),
  ],
};
export type Plant = keyof typeof PLANTS;

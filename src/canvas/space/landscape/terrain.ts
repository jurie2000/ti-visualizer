import * as THREE from "three";
import type { Point } from "../../../schema";
import { hash, patch } from "./nature";
import { isDark } from "../palette";
import {
  awayFrom,
  coreOf,
  freeSpot,
  spread,
  toRoads,
  type Lot,
  type Road,
  type SceneryModel,
  type Style,
} from "./roads";

const { smoothstep } = THREE.MathUtils;

/** `start`: Abstand zum Eigenen, ab dem es ansteigt, `slope` die größte Steigung ab dort. */
const HILLS: Record<Style, { rise: number; start: number; slope: number }> = {
  land: { rise: 620, start: 500, slope: 0.17 },
  ort: { rise: 420, start: 2300, slope: 0.16 },
  stadt: { rise: 420, start: 5200, slope: 0.15 },
  berge: { rise: 420, start: 900, slope: 0.42 },
};

/**
 * Höhe des Geländes (R-22): eben unter allem Eigenen und an Straßen. Nie steiler,
 * als die Kamera flach blicken kann, deshalb verdeckt kein Berg das eigene Haus.
 */
export function heightOf(
  model: SceneryModel,
  style: Style,
  roads: readonly Road[],
) {
  const { rise, start, slope } = HILLS[style];
  const core = coreOf(model);
  const high = style === "berge";
  // Einzelne Gipfel statt einer Wand, vorn nur ein niedriger Höhenzug
  const peaks = Array.from({ length: high ? 15 : 0 }, (_, i) => {
    const a = (i / 15) * Math.PI * 2 + hash(i, 1, 25) * 0.25;
    const far =
      Math.max(core.r - core.l, core.b - core.t) / 2 +
      3700 +
      hash(i, 2, 25) * 2300;
    const front = Math.sin(a) > 0.35;
    return {
      x: (core.l + core.r) / 2 + Math.cos(a) * far,
      y: (core.t + core.b) / 2 + Math.sin(a) * far,
      r: (1900 + hash(i, 3, 25) * 900) * (front ? 0.75 : 1),
      h: (1700 + hash(i, 4, 25) * 1100) * (front ? 0.3 : 1),
    };
  });
  const size = high ? 2100 : 1500;
  return (p: Point) => {
    const away = awayFrom(core, p);
    const far = away - start;
    if (far <= 0) return 0;
    const soft =
      patch(p.x / size + 3, p.y / size + 8, 21) * 0.65 +
      patch(p.x / (size * 0.45), p.y / (size * 0.45), 22) * 0.35;
    const rough = patch(p.x / 420, p.y / 420, 24) - 0.5;
    const peak = peaks.reduce((top, g) => {
      const q = Math.hypot(g.x - p.x, g.y - p.y) / g.r;
      if (q >= 1) return top;
      return Math.max(top, g.h * (1 - q) ** 1.25 * (1 + rough * 0.5 * (1 - q)));
    }, 0);
    const hill = high
      ? soft * smoothstep(far, 0, 1800)
      : smoothstep(soft, 0.3, 0.85) * smoothstep(far, 0, 1500);
    const verge = Math.max(toRoads(roads, p) - 210, 0) * (high ? 0.75 : 0.42);
    return Math.max(0, Math.min(peak + rise * hill, away * slope, verge));
  };
}

/** Felder je Umgebung. */
const FIELDS: Record<Style, number> = {
  land: 90,
  ort: 34,
  stadt: 0,
  berge: 26,
};
const PIXELS = 2048;
const hex = (c: THREE.Color) => `#${c.getHexString()}`;

/** Dreiecke des Rasters: ebene Stücke zusammengefasst, der unsichtbare Rand entfällt. */
function thinned(
  at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  cells: number,
  reach: number,
) {
  const index: number[] = [];
  const id = (i: number, j: number) => j * (cells + 1) + i;
  const split = (i: number, j: number, n: number) => {
    const [a, b, c, d] = [
      id(i, j),
      id(i + n, j),
      id(i, j + n),
      id(i + n, j + n),
    ];
    if ([a, b, c, d].every((k) => Math.hypot(at.getX(k), at.getZ(k)) > reach))
      return;
    const { lerp } = THREE.MathUtils;
    // So kleine Stufen an den Nähten sind aus der Entfernung nicht zu sehen
    const even = (u: number, v: number) =>
      Math.abs(
        at.getY(id(i + u, j + v)) -
          lerp(
            lerp(at.getY(a), at.getY(b), u / n),
            lerp(at.getY(c), at.getY(d), u / n),
            v / n,
          ),
      ) < 3;
    const steps = Array.from({ length: n + 1 }, (_, k) => k);
    if (n === 1 || steps.every((u) => steps.every((v) => even(u, v)))) {
      index.push(a, c, b, c, d, b);
      return;
    }
    const half = n / 2;
    for (const u of [0, half])
      for (const v of [0, half]) split(i + u, j + v, half);
  };
  for (let i = 0; i < cells; i += 8)
    for (let j = 0; j < cells; j += 8) split(i, j, 8);
  return index;
}

/** Gelände mit gemalten Feldern, Fels und Schnee; läuft zum Rand hin aus. */
export function buildTerrain(
  model: SceneryModel,
  style: Style,
  roads: readonly Road[],
  lots: readonly Lot[],
  height: (p: Point) => number,
  middle: Point,
  reach: number,
) {
  const dark = isDark();
  const core = coreOf(model);
  const free = freeSpot(model);
  const base = new THREE.Color(dark ? 0x333c2b : 0xd8d9bc);

  const picture = document.createElement("canvas");
  picture.width = picture.height = PIXELS;
  const pen = picture.getContext("2d");
  const scale = PIXELS / (reach * 2);
  if (pen) {
    pen.fillStyle = hex(base);
    pen.fillRect(0, 0, PIXELS, PIXELS);
  }
  const crops = dark
    ? [0x4a4a2c, 0x3f4a2c, 0x4f432f, 0x37452e]
    : [0xe3d08f, 0xc3cf93, 0xd0b98d, 0xdadfae, 0xb7c585];
  const fields: (Point & { r: number })[] = [];
  for (let i = 0; i < FIELDS[style] * 5 && fields.length < FIELDS[style]; i++) {
    const a = hash(i, 1, 41) * Math.PI * 2;
    const far = 700 + hash(i, 2, 41) * reach * 0.72;
    const p = {
      x: middle.x + Math.cos(a) * far,
      y: middle.y + Math.sin(a) * far,
    };
    const [w, d] = [480 + hash(i, 3, 41) * 520, 320 + hash(i, 4, 41) * 340];
    const r = Math.hypot(w, d) / 2;
    if (
      awayFrom(core, p) < r * 0.75 + (style === "ort" ? 2300 : 60) ||
      !free(p, r * 0.7) ||
      toRoads(roads, p) < r * 0.75 + 60 ||
      lots.some(
        (l) => Math.hypot(l.x - p.x, l.y - p.y) < spread(l) + r * 0.62,
      ) ||
      fields.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < (f.r + r) * 0.76) ||
      (style === "berge" && height(p) > 260)
    )
      continue;
    fields.push({ ...p, r });
    if (!pen) continue;
    const crop = new THREE.Color(crops[i % crops.length]);
    const [W, D] = [w * scale, d * scale];
    pen.save();
    pen.translate(
      (p.x - middle.x + reach) * scale,
      (p.y - middle.y + reach) * scale,
    );
    pen.rotate(
      (model.street?.along === "y" ? Math.PI / 2 : 0) +
        (hash(i, 5, 41) - 0.5) * 0.5,
    );
    pen.fillStyle = hex(crop);
    pen.fillRect(-W / 2, -D / 2, W, D);
    if (i % 3) {
      // Ackerfurchen
      pen.fillStyle = hex(crop.clone().multiplyScalar(dark ? 1.25 : 0.93));
      for (let y = -D / 2 + 4; y < D / 2 - 2; y += 5)
        pen.fillRect(-W / 2 + 3, y, W - 6, 1.6);
    }
    pen.restore();
  }

  const cells = style === "stadt" ? 112 : 192;
  const shape = new THREE.PlaneGeometry(
    reach * 2,
    reach * 2,
    cells,
    cells,
  ).rotateX(-Math.PI / 2);
  const at = shape.getAttribute("position");
  const tint = new Float32Array(at.count * 4);
  const [wood, rock, snow] = (
    dark ? [0x2c3626, 0x4a4843, 0x8d949c] : [0xbfc79f, 0xa39c90, 0xe4e6e6]
  ).map((c) => new THREE.Color(c)) as [THREE.Color, THREE.Color, THREE.Color];
  for (let i = 0; i < at.count; i++) {
    const [x, z] = [at.getX(i), at.getZ(i)];
    const h = height({ x: x + middle.x, y: z + middle.y });
    at.setY(i, h);
    let color = [1, 1, 1].map((c) => c - 0.1 * smoothstep(h, 0, 400));
    if (style === "berge") {
      const to = base
        .clone()
        .lerp(wood, smoothstep(h, 60, 400))
        .lerp(rock, smoothstep(h + (hash(i, 3) - 0.5) * 160, 600, 800))
        .lerp(snow, smoothstep(h + (hash(i, 4) - 0.5) * 180, 1150, 1300));
      color = [to.r / base.r, to.g / base.g, to.b / base.b];
    }
    const fade = 1 - smoothstep(Math.hypot(x, z), reach * 0.7, reach * 0.98);
    tint.set([...color, fade], i * 4);
  }
  shape.setAttribute("color", new THREE.BufferAttribute(tint, 4));
  shape.computeVertexNormals();
  shape.setIndex(thinned(at, cells, reach));
  const map = new THREE.CanvasTexture(picture);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(
    shape,
    new THREE.MeshLambertMaterial({
      map,
      vertexColors: true,
      transparent: true,
      flatShading: style === "berge",
    }),
  );
  mesh.position.set(middle.x, -6, middle.y);
  // Unter Grundstücken und Straßen (R-16)
  mesh.renderOrder = -101;
  mesh.receiveShadow = true;
  return { mesh, fields };
}

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Point } from "../../schema";
import { colorOf } from "./build";
import { box } from "./devices";
import { hash, tinted } from "./nature";
import { isDark } from "./palette";
import { pointOn, type Lot, type Road, type Style } from "./roads";

const STOREY = 95;

/** Satteldach über `w` mal `d`, Traufe auf Höhe `up`. */
const gable = (w: number, d: number, up: number, rise: number) =>
  new THREE.ExtrudeGeometry(
    new THREE.Shape([
      new THREE.Vector2(-d / 2 - 14, 0),
      new THREE.Vector2(d / 2 + 14, 0),
      new THREE.Vector2(0, rise),
    ]),
    { depth: w + 24, bevelEnabled: false },
  )
    .translate(0, up, -w / 2 - 12)
    .rotateY(Math.PI / 2);

type Tone = "wall" | "roof" | "pane" | "barn";
/** Teile eines Hauses, die Haustür zeigt nach +z. */
function partsOf({
  kind,
  w,
  d,
  floors,
  key,
}: Lot): [Tone, THREE.BufferGeometry][] {
  const h = floors * STOREY + 25;
  const levels = Array.from({ length: floors }, (_, i) => i * STOREY);
  if (kind === "block") {
    const piers = Array.from(
      { length: Math.ceil((w - 115) / 62) },
      (_, i) => -w / 2 + 75 + i * 62,
    );
    return [
      ["wall", box(w, h, d)],
      ["roof", box(w + 8, 10, d + 8, 0, h)],
      ...levels.flatMap((y): [Tone, THREE.BufferGeometry][] => [
        ["pane", box(w - 44, 42, d + 3, 0, 40 + y)],
        ["pane", box(w + 3, 42, d - 60, 0, 40 + y)],
      ]),
      // Pfeiler gliedern die Fensterbänder
      ...piers.map((x): [Tone, THREE.BufferGeometry] => [
        "wall",
        box(14, h - 30, d + 6, x, 30),
      ]),
      ...(hash(key, 2, 51) > 0.4
        ? [
            ["wall", box(70, 34, 60, w * 0.2, h + 10)] as [
              Tone,
              THREE.BufferGeometry,
            ],
          ]
        : []),
    ];
  }
  if (kind === "kirche") {
    const tower = -w / 2 - 40;
    return [
      ["wall", box(w, 170, d)],
      ["roof", gable(w, d, 170, 120)],
      ["wall", box(110, 380, 110, tower)],
      [
        "roof",
        new THREE.ConeGeometry(88, 230, 4)
          .rotateY(Math.PI / 4)
          .translate(tower, 495, 0),
      ],
    ];
  }
  const barn = -w / 2 - 170;
  return [
    ["wall", box(w, h, d)],
    ["roof", gable(w, d, h, d * 0.42)],
    ["wall", box(20, 46, 20, w * 0.25, h + d * 0.22, 14)],
    ["roof", box(38, 72, 4, 0, 0, d / 2)],
    ...levels.flatMap((y) =>
      [-0.32, 0.32].map((x): [Tone, THREE.BufferGeometry] => [
        "pane",
        box(44, 40, d + 3, x * w, 38 + y),
      ]),
    ),
    ...(kind === "hof"
      ? ([
          ["barn", box(180, 120, 380, barn, 0, -60)],
          [
            "roof",
            gable(380, 180, 120, 74)
              .rotateY(Math.PI / 2)
              .translate(barn, 0, -60),
          ],
        ] as [Tone, THREE.BufferGeometry][])
      : []),
  ];
}

/** Alle Nachbarhäuser als ein Netz, nach hinten blasser. */
export function buildNeighbours(
  lots: readonly Lot[],
  height: (p: Point) => number,
  away: (p: Point) => number,
) {
  const dark = isDark();
  const paper = colorOf("var(--color-bg)");
  const walls = dark
    ? [0x46453c, 0x4b463e, 0x3f4440]
    : [0xe9e3d0, 0xe2dcc6, 0xeadfcd, 0xdfe0d2];
  const roofs = dark
    ? [0x3b3a33, 0x4a3a30, 0x35393a]
    : [0xcdb49c, 0xc9c0a6, 0xc2a58c];
  const parts = lots.flatMap((lot) => {
    const light = hash(lot.key, 1, 51) > 0.5;
    const color: Record<Tone, number | undefined> = {
      wall: walls[lot.key % walls.length],
      roof: roofs[lot.key % roofs.length],
      pane: dark ? (light ? 0x9a7b45 : 0x35342e) : 0xb9c0b8,
      barn: dark ? 0x4a382c : 0xc7a588,
    };
    const pale = Math.min(away(lot) / 9000, 0.8);
    const at = new THREE.Matrix4()
      .makeRotationY(-lot.turn)
      .setPosition(lot.x, height(lot) - 4, lot.y);
    return partsOf(lot).map(([tone, shape]) =>
      tinted(
        shape,
        new THREE.Color(color[tone]).lerp(paper, pale),
      ).applyMatrix4(at),
    );
  });
  if (parts.length === 0) return undefined;
  const mesh = new THREE.Mesh(
    mergeGeometries(parts),
    new THREE.MeshLambertMaterial({ vertexColors: true }),
  );
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Gehwege, Zufahrten, Fahrbahnen und Linien, je Ebene ein Netz. */
export function buildStreets(
  roads: readonly Road[],
  lots: readonly Lot[],
  style: Style,
  middle: Point,
  reach: number,
) {
  const color = isDark()
    ? {
        kerb: 0x5e574d,
        road: 0x3a3733,
        line: 0x8c8474,
        path: 0x4a443c,
        walk: 0x514b42,
      }
    : {
        kerb: 0xb9b1a4,
        road: 0xd9d0c1,
        line: 0xfffaf0,
        path: 0xe6dcc8,
        walk: 0xe4d9c5,
      };
  const walks = hasWalks(style);
  const layers: THREE.BufferGeometry[][] = [[], [], [], []];
  const strip = (
    layer: number,
    a: Point,
    b: Point,
    wide: number,
    paint: number,
    over = 0,
  ) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const shape = new THREE.PlaneGeometry(
      length + over * 2,
      wide,
      Math.max(1, Math.round(length / 400)),
      1,
    )
      .rotateX(-Math.PI / 2)
      .rotateY(-Math.atan2(b.y - a.y, b.x - a.x))
      .translate((a.x + b.x) / 2, 0, (a.y + b.y) / 2);
    const { r, g, b: blue } = new THREE.Color(paint);
    const at = shape.getAttribute("position");
    const tint = new Float32Array(at.count * 4);
    for (let i = 0; i < at.count; i++) {
      const far = Math.hypot(at.getX(i) - middle.x, at.getZ(i) - middle.y);
      const fade =
        1 - THREE.MathUtils.smoothstep(far, reach * 0.6, reach * 0.93);
      tint.set([r, g, blue, fade], i * 4);
    }
    shape.setAttribute("color", new THREE.BufferAttribute(tint, 4));
    layers[layer]?.push(shape);
  };
  for (const road of roads) {
    const { a, b, main, length } = road;
    const over = (by: number) => (main ? 0 : by);
    if (walks) strip(0, a.at, b.at, 206, color.walk, over(60));
    strip(0, a.at, b.at, 134, color.kerb, over(30));
    strip(2, a.at, b.at, 118, color.road, over(59));
    for (let s = 130; s < length - 150; s += 130)
      strip(3, pointOn(road, s), pointOn(road, s + 60), 5, color.line);
    if (style !== "stadt") continue;
    // Zebrastreifen an den Kreuzungen
    for (const [crossing, s] of [
      [a, 92],
      [b, length - 92],
    ] as const)
      if (crossing.roads.length > 2)
        for (let k = -48; k <= 48; k += 16)
          strip(
            3,
            pointOn(road, s - 13, k),
            pointOn(road, s + 13, k),
            8,
            color.line,
          );
  }
  for (const lot of lots)
    strip(
      1,
      lot,
      lot.foot,
      lot.kind === "haus" || lot.kind === "kirche" ? 54 : 84,
      lot.kind === "hof" ? color.path : color.walk,
    );
  return layers.flatMap((shapes, i) => {
    if (shapes.length === 0) return [];
    const mesh = new THREE.Mesh(
      mergeGeometries(shapes),
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
      }),
    );
    // Über Grundstücken und eigenen Wegen, die unter der Fahrbahn münden (R-16)
    mesh.renderOrder = i - 5;
    mesh.receiveShadow = true;
    return [mesh];
  });
}

/** Nur Ort und Stadt haben Gehwege. */
export const hasWalks = (style: Style) => style === "ort" || style === "stadt";

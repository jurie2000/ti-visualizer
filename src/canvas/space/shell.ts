import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  hasHelipad,
  levelsAbove,
  STOREY,
  type House,
} from "../../engine/plan/houses";
import { rotate, type Spot } from "../../engine/plan/space";
import { SIDES } from "../../engine/plan/street";
import { middleOf } from "../../engine/plan/zones";
import type { Facility, Point, Zone } from "../../schema";
import { zoneColor } from "../../ui/deviceStyle";
import { ACCESS_SIZE } from "../../engine/plan/sizes";
import { SLAB, WALL } from "./build";
import { box } from "./devices";
import { colorOf, isDark } from "./palette";

/** Höhe der Außenwand eines offenen Stockwerks samt Bodenplatte. */
const RISE = WALL + SLAB;
const THICK = 8;
/** Raster der Fenster. */
const BAY = 120;

/** Wand und Rahmen je Gebäudeart (B-21), tagsüber und abends. */
const SKIN: Record<Facility, [number, number][]> = {
  praxis: [
    [0xf3e6cf, 0xc29a72],
    [0x6b5a48, 0x4a3d30],
  ],
  klinik: [
    [0xf7f7f4, 0x8fa8b3],
    [0x66686a, 0x45525a],
  ],
  rechenzentrum: [
    [0xb9c4ca, 0x7d8b94],
    [0x46525c, 0x303a42],
  ],
};

const lambert = (
  color: number,
  more: THREE.MeshLambertMaterialParameters = {},
) => new THREE.MeshLambertMaterial({ color, ...more });

/** Außenwand mit Fenstern, außen ist +z. Drei Gruppen: Wand, Rahmen, Glas. */
function wall(length: number, door: boolean, facility: Facility) {
  const body = [box(length, RISE, THICK)];
  const trim = [box(length + 2, 7, THICK + 5, 0, RISE - 7)];
  const glass: THREE.BufferGeometry[] = [];
  const count = Math.max(1, Math.floor((length - 60) / BAY));
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * BAY;
    if (door && Math.abs(x) < 75) continue;
    if (facility === "rechenzentrum")
      // Lüftungsgitter statt Fenster
      for (let k = 0; k < 4; k++)
        trim.push(box(84, 4, THICK + 3, x, SLAB + 60 + k * 8));
    else {
      // Klinik mit breitem Fensterband
      const w = facility === "klinik" ? 48 : 28;
      trim.push(box(w * 2 + 11, 50, THICK + 3, x, SLAB + 27));
      for (const side of [-1, 1])
        glass.push(box(w, 42, THICK + 5, x + side * (w / 2 + 1), SLAB + 31));
    }
  }
  if (door) {
    trim.push(
      box(96, 82, THICK + 4, 0, SLAB),
      box(130, 6, 50, 0, SLAB + 85, 24),
    );
    for (const x of [-22, 22]) glass.push(box(40, 74, THICK + 6, x, SLAB + 1));
  }
  // Ein Rechenzentrum hat sonst kein Glas, die Gruppe braucht trotzdem einen Körper
  if (glass.length === 0) glass.push(box(1, 1, 1, 0, SLAB));
  return mergeGeometries(
    [body, trim, glass].map((list) => mergeGeometries(list)),
    true,
  );
}

/** Satteldach über der Fläche `w` mal `d`: Ziegel, Giebel und Schornstein. */
function gable(w: number, d: number, dark: boolean): THREE.Mesh[] {
  const [over, rise] = [26, d * 0.27];
  const half = d / 2 + over;
  const slope = (side: number) =>
    box(w + over * 2, 10, Math.hypot(half, rise), 0, -5)
      .rotateX(side * Math.atan2(rise, half))
      .translate(0, rise / 2 + 2, (side * half) / 2);
  const end = new THREE.ExtrudeGeometry(
    new THREE.Shape([
      new THREE.Vector2(-d / 2, 0),
      new THREE.Vector2(d / 2, 0),
      new THREE.Vector2(0, rise * 0.94),
    ]),
    { depth: w, bevelEnabled: false },
  )
    .rotateY(Math.PI / 2)
    .translate(-w / 2, 0, 0);
  // Quader haben Indizes, der gezogene Giebel nicht
  const stones = [end, box(46, 90, 46, -w * 0.28, rise * 0.7, -d * 0.12)].map(
    (g) => (g.index ? g.toNonIndexed() : g),
  );
  return [
    new THREE.Mesh(
      mergeGeometries([slope(1), slope(-1)]),
      lambert(dark ? 0x5b3a2a : 0xb4694a),
    ),
    new THREE.Mesh(
      mergeGeometries(stones),
      lambert(dark ? 0x55504a : 0xe9e2d6),
    ),
  ];
}

/** Landeplatz und Aufzug auf dem Dach (S-6), ab der Mitte des obersten Stockwerks. */
export const roofOf = ({ area: { w, h } }: Zone) => ({
  pad: { x: w / 2 - 170, y: 0 },
  lift: { x: w / 2 - 375, y: -Math.min(95, h / 2 - 50) },
});
/** Höhe des Landeplatzes und des Dachs über der Decke. */
export const PAD = 39;
export const DECK = 8;

/** Flachdach mit Rand; Klinik mit Landeplatz und Solarmodulen, Rechenzentrum mit Kühlgeräten. */
function flat(
  floor: Zone,
  facility: Facility,
  pad: boolean,
  dark: boolean,
): THREE.Mesh[] {
  const { w, h: d } = floor.area;
  const stone = [
    box(w + 18, 26, 12, 0, 0, -d / 2 - 4),
    box(w + 18, 26, 12, 0, 0, d / 2 + 4),
    box(12, 26, d + 18, -w / 2 - 4),
    box(12, 26, d + 18, w / 2 + 4),
  ];
  const deep: THREE.BufferGeometry[] = [];
  const parts: THREE.Mesh[] = [
    new THREE.Mesh(box(w, 8, d), lambert(dark ? 0x4a4640 : 0xcfc6b8)),
  ];
  if (facility === "rechenzentrum")
    for (let i = 0; i < Math.floor((w - 60) / 150); i++)
      for (const z of [-d * 0.22, d * 0.22]) {
        const x = -w / 2 + 105 + i * 150;
        stone.push(box(118, 46, 84, x, 8, z));
        for (const e of [-29, 29])
          deep.push(
            new THREE.CylinderGeometry(23, 23, 8, 14).translate(x + e, 57, z),
          );
      }
  else {
    const free = pad ? w - 440 : w;
    for (let i = 0; i < Math.max(1, Math.floor(free / 420)); i++)
      stone.push(box(90, 44, 70, -w / 2 + 110 + i * 420, 8, -d * 0.2));
    for (let i = 0; i < Math.floor(free / 170); i++)
      deep.push(
        box(130, 5, 70)
          .rotateX(0.35)
          .translate(-w / 2 + 110 + i * 170, 22, d * 0.22),
      );
    if (pad) {
      const { pad: at, lift } = roofOf(floor);
      const { x } = at;
      parts.push(
        new THREE.Mesh(
          new THREE.CylinderGeometry(125, 125, 10, 32).translate(x, 34, 0),
          lambert(dark ? 0x4a5560 : 0x7d8d96),
        ),
        new THREE.Mesh(
          mergeGeometries([
            box(14, 2, 100, x - 32, 40),
            box(14, 2, 100, x + 32, 40),
            box(54, 2, 14, x, 40),
          ]),
          lambert(0xffffff),
        ),
        new THREE.Mesh(
          box(96, 96, 80, lift.x, DECK, lift.y),
          lambert(dark ? 0x5e6468 : 0xdfe3e2),
        ),
        new THREE.Mesh(
          box(60, 74, 4, lift.x, DECK, lift.y + 40),
          lambert(dark ? 0xffcf80 : 0x8fa9b3),
        ),
      );
    }
  }
  parts.push(
    new THREE.Mesh(mergeGeometries(stone), lambert(dark ? 0x55504a : 0xe9e2d6)),
  );
  if (deep.length > 0)
    parts.push(
      new THREE.Mesh(
        mergeGeometries(deep),
        lambert(
          facility === "rechenzentrum"
            ? dark
              ? 0x222a30
              : 0x56646e
            : dark
              ? 0x1b2a3a
              : 0x35506b,
        ),
      ),
    );
  return parts;
}

export interface ShellModel {
  /** Häuser mit Hülle, ihre Art und die Nummer der Wand mit der Haustür. */
  houses: readonly { house: House; facility: Facility; door: number }[];
  closed: ReadonlySet<string>;
  at: (p: Point) => Spot;
  /** Höhe der Wände eines offenen Hauses. */
  wallOf?: (id: string) => number;
}

/**
 * Außenwände und Dächer (R-15). Geschlossen reicht jede Wand bis zum nächsten
 * Stockwerk. Offen verbinden schlichte Wände und Eckpfosten die Stockwerke, das
 * Dach fehlt. Jedes Netz trägt die ID des Hauses in `userData`.
 */
export function buildShell({
  houses,
  closed,
  at,
  wallOf = () => WALL,
}: ShellModel) {
  const group = new THREE.Group();
  const dark = isDark();
  const walls: { mesh: THREE.Mesh; out: THREE.Vector3; low: number }[] = [];
  for (const { house, facility, door } of houses) {
    const shut = closed.has(house.id);
    const high = wallOf(house.id) + SLAB;
    const [skin, frame] = SKIN[facility][dark ? 1 : 0] ?? [0, 0];
    const plaster = lambert(skin);
    const tone = house.zone?.tone ?? "neutral";
    if (tone !== "neutral") plaster.color.lerp(colorOf(zoneColor(tone)), 0.35);
    const paint = [
      plaster,
      lambert(frame),
      dark
        ? lambert(0xffcf80, { emissive: 0xe09a3c, emissiveIntensity: 0.8 })
        : lambert(0x8fa9b3),
    ];
    const middle = ({ area }: Zone) => at(middleOf(area));
    const add = (
      floor: Zone,
      mesh: THREE.Mesh,
      { x, y }: Point = { x: 0, y: 0 },
      up = 0,
      turn = 0,
    ) => {
      const by = middle(floor);
      const d = rotate({ x, y }, by.turn);
      mesh.position.set(by.x + d.x, by.up - SLAB + up, by.y + d.y);
      mesh.rotation.y = turn - by.turn;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData = { id: house.id, floor: floor.id };
      group.add(mesh);
      return mesh;
    };
    for (const floor of house.floors) {
      const { w, h } = floor.area;
      const level = floor.level ?? 0;
      if (shut && level < (house.ground.level ?? 0)) continue;
      const above = house.floors.findLast((f) => (f.level ?? 0) > level);
      const rise = above ? middle(above).up - middle(floor).up : high;
      const height = shut ? STOREY : Math.min(high, rise);
      SIDES.forEach(({ nx, ny }, side) => {
        const length = (nx ? h : w) + 14;
        const out = { x: nx * (w / 2 + 5), y: ny * (h / 2 + 5) };
        const turn = Math.atan2(nx, ny);
        const face = add(
          floor,
          new THREE.Mesh(
            wall(length, floor === house.ground && side === door, facility),
            paint,
          ),
          out,
          0,
          turn,
        );
        face.scale.y = height / RISE;
        if (shut) return;
        const n = rotate({ x: nx, y: ny }, middle(floor).turn);
        const to = new THREE.Vector3(n.x, 0, n.y);
        walls.push({ mesh: face, out: to, low: 0.09 });
        if (rise <= height) return;
        const fill = add(
          floor,
          new THREE.Mesh(box(length, rise - height, THICK), paint[0]),
          out,
          height,
          turn,
        );
        walls.push({ mesh: fill, out: to, low: 0 });
      });
      if (shut) {
        if (floor.access)
          add(
            floor,
            new THREE.Mesh(
              box(ACCESS_SIZE + 8, STOREY, ACCESS_SIZE + 8),
              paint[0],
            ),
            {
              x: (w + ACCESS_SIZE) / 2 + 12,
              y: -(h - ACCESS_SIZE - 8) / 2,
            },
          );
        // Auch ein breiteres Stockwerk unter einem schmalen ist oben zu
        const tall = levelsAbove(house) > 2;
        const roof = above
          ? [new THREE.Mesh(box(w, 4, h, 0, -4), paint[0])]
          : facility === "praxis" && !tall
            ? gable(w, h, dark)
            : flat(floor, facility, hasHelipad(house, facility), dark);
        for (const part of roof) add(floor, part, undefined, STOREY);
      } else if (above)
        // Halten die Stockwerke auch dort zusammen, wo die Wand zur Kamera fehlt
        for (const [x, y] of [
          [-w / 2, -h / 2],
          [w / 2, -h / 2],
          [w / 2, h / 2],
          [-w / 2, h / 2],
        ] as const)
          add(floor, new THREE.Mesh(box(12, rise, 12), paint[1]), { x, y });
    }
  }
  const full = walls.map(({ mesh }) => mesh.scale.y);
  return {
    group,
    /** Senkt die Wände zwischen Kamera und Haus; `true`, wenn sich etwas geändert hat. */
    sink: (camera: THREE.Camera) => {
      let changed = false;
      walls.forEach(({ mesh, out, low }, i) => {
        const facing = camera.position
          .clone()
          .sub(mesh.position)
          .setY(0)
          .normalize()
          .dot(out);
        const down = THREE.MathUtils.smoothstep(facing, 0.02, 0.22);
        const to =
          (full[i] ?? 1) * Math.max(THREE.MathUtils.lerp(1, low, down), 0.001);
        if (Math.abs(mesh.scale.y - to) < 0.002) return;
        mesh.scale.y = to;
        mesh.visible = to > 0.01;
        changed = true;
      });
      return changed;
    },
  };
}

import * as THREE from "three";
import type { Point } from "../../../schema";
import { GROUND } from "./ground";
import { buildLife } from "./life";
import { hash, patch, PLANTS, farFrom, type Plant } from "./nature";
import { buildNeighbours, buildStreets, hasWalks } from "./neighbours";
import { isDark } from "../palette";
import { buildSky } from "./sky";
import {
  awayFrom,
  coreOf,
  freeSpot,
  lotsOf,
  pointOn,
  roadsOf,
  spread,
  toRoads,
  type SceneryModel,
  type Style,
} from "./roads";
import { buildTerrain, heightOf } from "./terrain";

const CELL = 165;
/** Ab diesem Abstand reichen einfachere Baumkronen. */
const FAR = 1800;
/** Ab dieser Dichte steht eine Pflanze, kleiner heißt mehr Wald. */
const SPARSE: Record<Style, number> = {
  land: 0.6,
  ort: 0.68,
  stadt: 0.8,
  berge: 0.5,
};

/** Umgebung um alles Eigene: Gelände, Straßen, Nachbarhäuser, Pflanzen, Menschen, Autos (R-18) und Himmel (R-24). */
export function buildScenery(model: SceneryModel, style: Style) {
  const group = new THREE.Group();
  group.position.y = GROUND;
  const core = coreOf(model);
  const middle = { x: (core.l + core.r) / 2, y: (core.t + core.b) / 2 };
  const reach =
    Math.max(core.r - core.l, core.b - core.t) / 2 +
    (style === "berge" ? 8600 : 6800);
  const roads = roadsOf(model, style, reach);
  const lots = lotsOf(model, style, roads, reach);
  const height = heightOf(model, style, roads);
  const away = (p: Point) => awayFrom(core, p);
  const free = freeSpot(model);
  const { mesh, fields } = buildTerrain(
    model,
    style,
    roads,
    lots,
    height,
    middle,
    reach,
  );
  group.add(mesh, ...buildStreets(roads, lots, style, middle, reach));
  const houses = buildNeighbours(lots, height, away);
  if (houses) group.add(houses);

  const spots: Record<Plant, [near: THREE.Matrix4[], far: THREE.Matrix4[]]> = {
    tree: [[], []],
    fir: [[], []],
    bush: [[], []],
  };
  const plant = (kind: Plant, p: Point, key: number) => {
    const h = height(p);
    // Über der Baumgrenze wächst nichts
    if (h > 760) return;
    const size = 0.75 + hash(key, 4) * 0.6;
    spots[kind][kind !== "fir" && away(p) > FAR ? 1 : 0].push(
      new THREE.Matrix4()
        .makeRotationY(p.x)
        .scale(new THREE.Vector3(size, size, size))
        .setPosition(p.x, h - 5, p.y),
    );
  };
  const wide = Math.min(reach * 0.74, 7200);
  const n = Math.ceil(wide / CELL);
  // Auf dem Raster des Plans, damit Pflanzen beim Verschieben eines Hauses stehen bleiben
  const [ci, cj] = [Math.round(middle.x / CELL), Math.round(middle.y / CELL)];
  for (let i = ci - n; i <= ci + n; i++)
    for (let j = cj - n; j <= cj + n; j++) {
      const p = {
        x: (i + 0.15 + hash(i, j) * 0.7) * CELL,
        y: (j + 0.15 + hash(i, j, 1) * 0.7) * CELL,
      };
      const dense = patch(p.x / 900, p.y / 900) * 0.8 + hash(i, j, 2) * 0.4;
      if (
        dense < SPARSE[style] ||
        Math.hypot(p.x - middle.x, p.y - middle.y) > wide ||
        !free(p, 90) ||
        toRoads(roads, p) < 150 ||
        lots.some((l) => Math.hypot(l.x - p.x, l.y - p.y) < spread(l) + 45) ||
        lots.some((l) => farFrom(p, l, l.foot) < 80) ||
        fields.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < f.r * 0.92)
      )
        continue;
      // Neben Eigenem nur Büsche, Bäume verdeckten den Einblick
      const kind =
        away(p) < 150 || hash(i, j, 3) < 0.13
          ? "bush"
          : patch(p.x / 1500 + 40, p.y / 1500) >
              (style === "berge" ? 0.2 : 0.62)
            ? "fir"
            : "tree";
      plant(kind, p, i * 1000 + j);
    }
  if (hasWalks(style))
    roads.forEach((road, i) => {
      for (const side of [-122, 122])
        for (
          let s = 190;
          s < road.length - 170;
          s += style === "stadt" ? 250 : 330
        ) {
          const p = pointOn(road, s, side);
          if (
            away(p) > 60 &&
            away(p) < reach * 0.62 &&
            free(p, 60) &&
            !lots.some((l) => farFrom(p, l, l.foot) < 80)
          )
            plant("tree", p, i * 77 + s);
        }
    });
  const dark = isDark();
  const crown: Record<Plant, number> = dark
    ? { tree: 0x5c6e48, fir: 0x44583f, bush: 0x5c6e48 }
    : { tree: 0x8fa073, fir: 0x74906b, bush: 0x8fa073 };
  for (const kind of ["tree", "fir", "bush"] as const)
    spots[kind].forEach((places, far) => {
      if (places.length === 0) return;
      PLANTS[kind](far ? 0 : 1).forEach((shape, part) => {
        const plants = new THREE.InstancedMesh(
          shape,
          new THREE.MeshLambertMaterial({
            color: part ? crown[kind] : dark ? 0x4a3a2c : 0x8c6f55,
          }),
          places.length,
        );
        places.forEach((m, i) => {
          plants.setMatrixAt(i, m);
        });
        plants.castShadow = plants.receiveShadow = true;
        group.add(plants);
      });
    });

  const life = buildLife(model, style, roads, lots, middle, reach);
  const sky = buildSky(
    middle,
    reach,
    Math.hypot(core.r - core.l, core.b - core.t) / 2,
  );
  group.add(life.group, ...sky.parts);
  const move: typeof life.move = (seconds, priority) => {
    life.move(seconds, priority);
    sky.drift(seconds);
  };
  return { group, move };
}

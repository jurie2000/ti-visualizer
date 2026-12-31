import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Point } from "../../../schema";
import { box } from "../devices";
import { HAIR, SKIN } from "../story/figures";
import { farFrom, hash } from "./nature";
import { hasWalks } from "./neighbours";
import { isDark } from "../palette";
import {
  pointOn,
  type Crossing,
  type Lot,
  type Road,
  type SceneryModel,
  type Style,
} from "./roads";

const { clamp, lerp, smoothstep } = THREE.MathUtils;

const CROWD: Record<Style, { cars: number; people: number }> = {
  land: { cars: 5, people: 8 },
  ort: { cars: 12, people: 26 },
  stadt: { cars: 26, people: 60 },
  berge: { cars: 5, people: 8 },
};
/** Abstand der Fahrspur von der Mitte der Straße. */
export const LANE = 29;
/** Am Rand, um dem Rettungswagen Platz zu machen. */
const ASIDE = 62;
const PAINTS = [0xf4efe6, 0x6d7f8c, 0xa8563c, 0x4a4f55, 0xc9b27c, 0x7f98a8];
const CLOTHES = [
  0x7f93a3, 0xa9785c, 0x8d8a5c, 0x9a7f95, 0xd8cdb8, 0x5e7580, 0xb0604a,
];
const pick = <T>(list: readonly T[], roll: number) =>
  list[Math.floor(roll * list.length)];

/** Was im Szenario gerade Vorrang hat (R-23). */
export interface Priority {
  /** Stelle des Rettungswagens. */
  siren?: Point | undefined;
  /** Der Weg zur Haustür gehört den Figuren des Szenarios. */
  busy?: boolean;
}

interface Car extends Point {
  road: Road;
  /** Fährt von `a` nach `b`. */
  ahead: boolean;
  /** Strecke auf der Straße seit der letzten Kreuzung. */
  s: number;
  speed: number;
  top: number;
  turn: number;
  side: number;
  turns: number;
}

/** Menschen und Autos (R-23). Jede Form ist ein Zeichenaufruf, Schatten sind weiche Flecken. */
export function buildLife(
  model: SceneryModel,
  style: Style,
  roads: readonly Road[],
  lots: readonly Lot[],
  middle: Point,
  reach: number,
) {
  const group = new THREE.Group();
  const dark = isDark();
  const lambert = (color = 0xffffff) =>
    new THREE.MeshLambertMaterial({ color });
  const batch = (
    shape: THREE.BufferGeometry,
    material: THREE.Material,
    count: number,
  ) => {
    const mesh = new THREE.InstancedMesh(shape, material, count);
    // Die Hülle gälte nur für die erste Lage
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const spot = (w: number, d: number, count: number) =>
    batch(
      new THREE.CircleGeometry(1, 16)
        .rotateX(-Math.PI / 2)
        .scale(w, 1, d)
        .translate(0, 1.4, 0),
      new THREE.MeshBasicMaterial({
        color: 0,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
      count,
    );
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pose = ({ x, y }: Point, turn: number, size = 1) =>
    matrix.compose(
      new THREE.Vector3(x, 0, y),
      quaternion.setFromAxisAngle(up, -turn),
      new THREE.Vector3().setScalar(Math.max(size, 0.001)),
    );

  const { cars: carCount, people } = CROWD[style];
  const mains = roads.filter((r) => r.main);
  const near = roads.filter((r) => {
    const c = pointOn(r, r.length / 2);
    return Math.hypot(c.x - middle.x, c.y - middle.y) < reach * 0.6;
  });
  const cars = Array.from({ length: carCount }, (_, i): Car[] => {
    // Vier Autos beginnen auf der Hauptstraße, die liegt vorn im Bild
    const inner = mains.length > 2 ? mains.slice(1, -1) : mains;
    const road = pick(i < 4 ? inner : near, hash(i, 2, 62));
    if (!road) return [];
    return [
      {
        road,
        ahead: hash(i, 3, 62) > 0.5,
        s: 100 + hash(i, 4, 62) * Math.max(road.length - 300, 60),
        speed: 0,
        top: 230 + hash(i, 5, 62) * 90,
        side: LANE,
        turns: 0,
        // Ohne Lage springt das erste Bild an die richtige Stelle
        x: Number.NaN,
        y: Number.NaN,
        turn: 0,
      },
    ];
  }).flat();
  const parked = lots.filter(
    ({ kind, key }) =>
      (kind === "haus" || kind === "hof") && hash(key, 1, 61) > 0.45,
  );
  const total = cars.length + parked.length;
  const wheels = [-28, 28].map((x) =>
    new THREE.CylinderGeometry(10, 10, 45, 8)
      .rotateX(Math.PI / 2)
      .translate(x, 10, 0),
  );
  const body = batch(
    mergeGeometries([box(92, 26, 42, 0, 10), box(46, 4, 36, -4, 52)]),
    lambert(),
    total,
  );
  const carParts = [
    body,
    batch(box(52, 17, 37, -4, 36), lambert(dark ? 0x20262c : 0x51626b), total),
    batch(mergeGeometries(wheels), lambert(0x2e2b25), total),
    spot(56, 29, total),
    ...(dark
      ? [
          batch(
            box(3, 8, 34, 46, 20),
            new THREE.MeshBasicMaterial({ color: 0xffe0a0 }),
            total,
          ),
        ]
      : []),
  ];
  for (let i = 0; i < total; i++) {
    body.setColorAt(i, new THREE.Color(pick(PAINTS, hash(i, 7, 62))));
  }
  parked.forEach(({ front, foot }, i) => {
    const turn = Math.atan2(foot.y - front.y, foot.x - front.x);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    // Neben der Haustür
    pose(
      {
        x: front.x + cos * 62 - sin * 66,
        y: front.y + sin * 62 + cos * 66,
      },
      turn,
    );
    for (const part of carParts) part.setMatrixAt(cars.length + i, matrix);
  });

  /** Wer eine Kreuzung gerade befährt. */
  const taken = new Map<Crossing, Car>();
  const drive = (car: Car, dt: number, siren: Point | undefined) => {
    const end = car.ahead ? car.road.b : car.road.a;
    const left = car.road.length - car.s;
    let want = car.top;
    for (const o of cars)
      if (
        o !== car &&
        o.road === car.road &&
        o.ahead === car.ahead &&
        o.s > car.s
      )
        want = Math.min(want, Math.max(0, (o.s - car.s - 135) * 1.6));
    const aside =
      !!siren &&
      car.road.main &&
      Math.hypot(siren.x - car.x, siren.y - car.y) < 1100;
    if (end.roads.length > 2) {
      if (left < 330) want = Math.min(want, 170);
      const other = taken.get(end);
      if (left < 125 && left > 60 && other && other !== car) want = 0;
      else if (left < 125) taken.set(end, car);
    }
    if (aside) want = 0;
    for (const [crossing, who] of taken)
      if (who === car && crossing !== end && car.s > 135)
        taken.delete(crossing);
    car.speed += clamp(want - car.speed, -520 * dt, 200 * dt);
    car.s += car.speed * dt;
    if (car.s >= car.road.length) {
      const next = end.roads.filter((r) => r !== car.road);
      const straight = car.road.main && next.find((r) => r.main);
      const roll = () => hash(car.top, car.turns++, 63);
      const road = straight && roll() < 0.6 ? straight : pick(next, roll());
      if (road) {
        car.s -= car.road.length;
        car.ahead = road.a === end;
        car.road = road;
      } else {
        car.s = 0;
        // Am Ende der Hauptstraße kommt es am anderen Ende wieder, in einer Sackgasse wendet es
        const again = car.ahead ? mains[0] : mains.at(-1);
        if (car.road.main && again) {
          car.road = again;
          car.x = Number.NaN;
        } else car.ahead = !car.ahead;
      }
    }
    const { road, ahead, s } = car;
    const turn = Math.atan2(road.dir.y, road.dir.x) + (ahead ? 0 : Math.PI);
    car.side += ((aside ? ASIDE : LANE) - car.side) * Math.min(dt * 2, 1);
    const to = pointOn(
      road,
      ahead ? s : road.length - s,
      ahead ? car.side : -car.side,
    );
    if (Number.isNaN(car.x)) Object.assign(car, to, { turn });
    const ease = 1 - Math.exp(-dt * 5.5);
    const off = Math.atan2(
      Math.sin(turn - car.turn),
      Math.cos(turn - car.turn),
    );
    car.turn += off * ease;
    car.x = lerp(car.x, to.x, Math.min(1, ease * 1.7));
    car.y = lerp(car.y, to.y, Math.min(1, ease * 1.7));
  };

  // Besucher zwischen Gehweg und eigener Haustür, alle anderen auf den Gehwegen
  const side = hasWalks(style) ? 88 : 80;
  const guests = model.ways.flatMap(({ path: [door, porch, foot] }, i) => {
    const long = Math.hypot(foot.x - porch.x, foot.y - porch.y);
    const k = Math.max(1 - side / long, 0);
    const kerb = {
      x: lerp(porch.x, foot.x, k),
      y: lerp(porch.y, foot.y, k),
    };
    return [-16, 16].map((off, n) => ({
      line: [kerb, porch, door],
      off,
      at: hash(i, n, 71),
      speed: 40 + 8 * n,
      guest: true,
    }));
  });
  const byDistance = near.toSorted(
    (p, q) => farFrom(middle, p.a.at, p.b.at) - farFrom(middle, q.a.at, q.b.at),
  );
  const strollers = Array.from({ length: people }, (_, i) => {
    const road = pick(byDistance, hash(i, 1, 72) ** 1.7);
    if (!road) return [];
    // Der Gehweg endet vor der Kreuzung, draußen auf der Hauptstraße geht niemand
    const here =
      (middle.x - road.a.at.x) * road.dir.x +
      (middle.y - road.a.at.y) * road.dir.y;
    const ends = [110, road.length - 110].map((s) =>
      road.main ? clamp(s, here - 3200, here + 3200) : s,
    );
    const off = (hash(i, 2, 72) > 0.5 ? 1 : -1) * (side + hash(i, 4, 72) * 10);
    return [
      {
        line: ends.map((s) => pointOn(road, s)),
        off,
        at: hash(i, 3, 72),
        speed: 34 + hash(i, 5, 72) * 18,
        guest: false,
      },
    ];
  }).flat();
  const walkers = [...guests, ...strollers].map((w) => {
    const parts = w.line.slice(1).map((b, i) => {
      const a = w.line[i] ?? b;
      return { a, b, length: Math.hypot(b.x - a.x, b.y - a.y) };
    });
    return { ...w, parts, all: parts.reduce((sum, p) => sum + p.length, 0) };
  });
  const count = walkers.length;
  const dress = batch(
    new THREE.CapsuleGeometry(12, 22, 3, 8).translate(0, 48, 0),
    lambert(),
    count,
  );
  const heads = batch(
    new THREE.SphereGeometry(10, 10, 8).translate(0, 77, 0),
    lambert(),
    count,
  );
  const persons = [
    dress,
    heads,
    batch(
      new THREE.SphereGeometry(10.6, 10, 6, 0, 7, 0, 1.35).translate(
        -0.8,
        78,
        0,
      ),
      lambert(HAIR),
      count,
    ),
    spot(16, 13, count),
  ];
  const legs = batch(box(9, 28, 8, 0, -28), lambert(0x4a4a4c), count * 2);
  walkers.forEach((_, i) => {
    dress.setColorAt(i, new THREE.Color(pick(CLOTHES, hash(i, 8, 72))));
    heads.setColorAt(i, new THREE.Color(SKIN[i % SKIN.length]));
  });
  const leg = new THREE.Matrix4();
  const stroll = (
    w: (typeof walkers)[number],
    i: number,
    time: number,
    busy: boolean,
  ) => {
    const s = (time * w.speed + w.at * w.all * 2) % (w.all * 2 || 1);
    const back = s > w.all;
    let left = back ? 2 * w.all - s : s;
    // Besucher verschwinden durch die Haustür
    const size =
      w.guest && busy ? 0 : w.guest ? smoothstep(w.all - left, 0, 30) : 1;
    const part =
      w.parts.find((p) => {
        if (left <= p.length) return true;
        left -= p.length;
        return false;
      }) ?? w.parts.at(-1);
    if (!part) return;
    const { a, b, length } = part;
    const turn = Math.atan2(b.y - a.y, b.x - a.x);
    const k = length > 0 ? Math.min(left / length, 1) : 0;
    pose(
      {
        x: lerp(a.x, b.x, k) - Math.sin(turn) * w.off,
        y: lerp(a.y, b.y, k) + Math.cos(turn) * w.off,
      },
      turn + (back ? Math.PI : 0),
      size,
    );
    for (const p of persons) p.setMatrixAt(i, matrix);
    const swing = Math.sin(time * 7 + i) * 0.5;
    [-6, 6].forEach((z, n) => {
      leg.makeRotationZ(n ? -swing : swing).setPosition(0, 30, z);
      legs.setMatrixAt(i * 2 + n, leg.premultiply(matrix));
    });
  };

  let time = 0;
  /** Bewegt alles um `dt` Sekunden weiter. */
  const move = (dt: number, { siren, busy = false }: Priority = {}) => {
    time += dt;
    cars.forEach((car, i) => {
      drive(car, dt, siren);
      // Am Rand der Welt blenden sie aus
      const far = Math.hypot(car.x - middle.x, car.y - middle.y);
      pose(car, car.turn, 1 - smoothstep(far, reach * 0.62, reach * 0.7));
      for (const part of carParts) part.setMatrixAt(i, matrix);
    });
    walkers.forEach((w, i) => {
      stroll(w, i, time, busy);
    });
    for (const mesh of [...carParts, ...persons, legs])
      mesh.instanceMatrix.needsUpdate = true;
  };
  move(0);
  return { group, move, cars };
}

import {
  centreOf,
  houseAt,
  STOREY,
  type House,
} from "../../../engine/plan/houses";
import { rotate, type Spot } from "../../../engine/plan/space";
import { SIDES, type Street, type Way } from "../../../engine/plan/street";
import {
  corridorOf,
  DEFAULT_DOOR,
  DOOR,
  doorAt,
  middleOf,
} from "../../../engine/plan/zones";
import type { Chapter, Point, Topology, Zone } from "../../../schema";
import { NODE_SIZE } from "../../../engine/plan/sizes";
import { SLAB } from "../build";
import { flightAt, UNLOAD } from "./flight";
import { GROUND } from "../landscape/ground";
import { DECK, PAD, roofOf } from "../shell";

/** Punkt der Szene, `up` ist die Höhe. */
export interface Step extends Point {
  up: number;
}
export type Who = "wagen" | "heli" | "trage" | "bett" | "fuss" | "bote";

/** Weg einer Figur innerhalb eines Kapitels, `from` und `to` als Anteil von 0 bis 1. */
export interface Walk {
  who: Who;
  from: number;
  to: number;
  /** Zwischen zwei Strecken wechselt die Figur das Stockwerk oder geht durch die Haustür. */
  legs: Step[][];
  /** Danach nicht mehr zu sehen. */
  leaves?: boolean;
}

export interface Ground {
  topology: Pick<Topology, "nodes" | "zones">;
  houses: readonly House[];
  /** Lage im Raum, wie die Szene sie gerade zeigt. */
  at: (p: Point) => Spot;
  street: Street | undefined;
  wayOf: (house: House) => Way | undefined;
  /** Häuser mit Landeplatz (S-6). */
  pads: readonly House[];
}

/** Der Hubschrauber landet auf dem Haus des Ziels, hat es keinen Platz, auf dem ersten. */
export const landingOf = (pads: readonly House[], home: string | undefined) =>
  pads.find((h) => h.id === home) ?? pads[0];

const flip = (legs: Step[][]) => legs.map((l) => l.toReversed()).toReversed();

/** Wege zwischen Arbeitsplätzen und zur Straße (R-19). */
export function pathsOf({ topology, houses, at, street, wayOf, pads }: Ground) {
  const raise = (p: Point): Step => {
    const { x, y, up } = at(p);
    return { x, y, up };
  };
  const zoneAt = (kind: Zone["kind"], p: Point) =>
    topology.zones.find(
      ({ kind: k, area: a }) =>
        k === kind &&
        p.x >= a.x &&
        p.x <= a.x + a.w &&
        p.y >= a.y &&
        p.y <= a.y + a.h,
    );
  const placeOf = (node: string) => {
    const pc = centreOf(node, topology, NODE_SIZE);
    if (!pc) return undefined;
    const room = zoneAt("raum", pc);
    const floor = zoneAt("stockwerk", pc);
    const { x, y, w, h } = room?.area ?? { x: pc.x, y: pc.y, w: 0, h: 130 };
    return {
      room,
      floor,
      house: houseAt(houses, pc),
      stand: { x: x + w / 2, y: y + h * 0.74 },
      staff: { x: pc.x + 6, y: pc.y + 72 },
    };
  };
  type Place = NonNullable<ReturnType<typeof placeOf>>;

  /** Vom Platz im Raum durch die Tür in den Flur. */
  const toCorridor = ({ stand, room, floor }: Place): Point[] => {
    if (!room || !floor) return [stand];
    const { side, at: along } = room.door ?? DEFAULT_DOOR;
    const { nx, ny } = SIDES[
      ["top", "right", "bottom", "left"].indexOf(side)
    ] ?? { nx: 0, ny: 1 };
    const { x, y, w, h } = room.area;
    const mid = doorAt(nx ? h : w, along) + DOOR / 2;
    const door = (d: number) => ({
      x: nx ? x + w / 2 + nx * (w / 2 + d) : x + mid,
      y: ny ? y + h / 2 + ny * (h / 2 + d) : y + mid,
    });
    const out = door(20);
    return [
      stand,
      door(-20),
      out,
      { x: out.x, y: corridorOf(floor, topology.zones) },
    ];
  };
  /** Treppenhaus oder Fahrstuhl stehen am rechten Rand (B-15). */
  const liftOf = (f: Zone): Point[] => {
    const x = f.area.x + f.area.w - 40;
    return [
      { x, y: corridorOf(f, topology.zones) },
      { x, y: f.area.y + 60 },
    ];
  };
  const inside = (a: Place, b: Place): Step[][] => {
    const [p, q] = [toCorridor(a), toCorridor(b).toReversed()];
    if (a.room && a.room === b.room) return [[a.stand, b.stand].map(raise)];
    if (!a.floor || !b.floor || a.floor === b.floor)
      return [[...p, ...q].map(raise)];
    return [
      [...p, ...liftOf(a.floor)].map(raise),
      [...liftOf(b.floor).toReversed(), ...q].map(raise),
    ];
  };
  const outside = ({ x, y }: Point): Step => ({ x, y, up: GROUND });
  /** Von der Straße zum Platz; ohne Haus oder Straße leer. */
  const enter = (to: Place): Step[][] => {
    const { house } = to;
    const way = house && wayOf(house);
    if (!way) return [];
    const { ground } = house;
    const side = SIDES[way.door] ?? SIDES[2];
    const { x, y, w, h } = ground.area;
    // Hinter der Haustür beginnt der Flur
    const hall: Place = {
      room: undefined,
      floor: ground,
      house,
      stand: {
        x: x + w / 2 + side.nx * (w / 2 - 30),
        y: corridorOf(ground, topology.zones),
      },
      staff: { x, y: y + h },
    };
    return [way.path.toReversed().map(outside), ...inside(hall, to)];
  };
  const between = (a: Place, b: Place): Step[][] => {
    if (a.house === b.house) return inside(a, b);
    const [out, into] = [flip(enter(a)), enter(b)];
    const foot = out.pop();
    const [road, ...rest] = into;
    // Ohne Haus oder Straße gibt es keinen Weg, die Figur wechselt den Ort
    if (!foot || !road) return [[raise(a.stand)], [raise(b.stand)]];
    return [...out, [...foot, ...road], ...rest];
  };
  /** Stelle auf der Straße, `along` entlang ab dem Weg zur Haustür. */
  const road = (foot: Point, along: number, side = 0) =>
    outside(
      street?.along === "y"
        ? { x: foot.x + side, y: foot.y + along }
        : { x: foot.x + along, y: foot.y + side },
    );
  const landing = (to: Place | undefined) => landingOf(pads, to?.house?.id);
  /** Landeplatz und der Weg der Trage zum Aufzug auf dem Dach des geschlossenen Hauses. */
  const roof = (to: Place | undefined) => {
    const top = landing(to)?.floors[0];
    if (!top) return undefined;
    const middle = at(middleOf(top.area));
    const { pad, lift } = roofOf(top);
    const spot = (p: Point, up: number): Step => {
      const d = rotate(p, middle.turn);
      return {
        x: middle.x + d.x,
        y: middle.y + d.y,
        up: middle.up - SLAB + STOREY + up,
      };
    };
    const front = lift.y + 65;
    return {
      pad: spot(pad, PAD),
      walk: [
        spot({ x: pad.x - 40, y: 0 }, PAD),
        spot({ x: pad.x - 125, y: front / 2 }, PAD),
        spot({ x: pad.x - 150, y: front }, DECK),
        spot({ x: lift.x, y: front }, DECK),
        spot({ x: lift.x, y: lift.y + 30 }, DECK),
      ],
    };
  };
  /** Vom Aufzug zum Platz, in ein anderes Haus durch das Erdgeschoss. */
  const fromLift = (to: Place): Step[][] => {
    const house = landing(to);
    const floor = house === to.house ? to.floor : house?.ground;
    const [stand, lift] = floor ? liftOf(floor) : [];
    if (!floor || !stand || !lift) return [[raise(to.stand)]];
    const [first = [], ...rest] = between(
      { room: undefined, floor, house, stand, staff: stand },
      to,
    );
    return [[raise(lift), ...first], ...rest];
  };
  return { raise, placeOf, between, enter, road, roof, fromLift };
}

/** Wo der Patient vor einem Kapitel ist und wie er unterwegs ist. */
function patientBefore(chapters: readonly Chapter[], at: number) {
  let here: string | undefined;
  let who: "bett" | "fuss" = "fuss";
  chapters.slice(0, at).forEach((c, i) => {
    if (c.kind === "aktion") {
      if (c.along) here = c.node;
    } else if (c.kind === "stationaer") {
      here = c.room;
      who = "bett";
    } else {
      who = c.kind === "zufuss" || c.kind === "heimweg" ? "fuss" : "bett";
      here = c.kind === "heimweg" ? undefined : goalOf(chapters, i);
    }
  });
  return { here, who };
}
/** Erstes Ziel des Patienten nach seiner Ankunft: Arbeitsplatz oder Zimmer. */
export const goalOf = (chapters: readonly Chapter[], from: number) => {
  const goal = chapters
    .slice(from)
    .find((c) => (c.kind === "aktion" && c.along) || c.kind === "stationaer");
  return goal?.node ?? goal?.room;
};

/**
 * Wege der Figuren in einem Kapitel (R-19). Folgt allein aus den Kapiteln davor,
 * deshalb lässt sich jedes Kapitel direkt anspringen. `needsCard` nennt Aktionen
 * mit Gesundheitskarte: Bleibt der Patient zurück, bringt jemand die Karte.
 */
export function walksOf(
  chapters: readonly Chapter[],
  at: number,
  paths: ReturnType<typeof pathsOf>,
  needsCard: (action: string) => boolean,
): Walk[] {
  const chapter = chapters[at];
  if (!chapter) return [];
  const { here, who } = patientBefore(chapters, at);
  const from = here === undefined ? undefined : paths.placeOf(here);
  const stay: Walk[] = from
    ? [{ who, from: 0, to: 0, legs: [[paths.raise(from.stand)]] }]
    : [];

  if (chapter.kind === "aktion") {
    const to = paths.placeOf(chapter.node ?? "");
    if (!to) return stay;
    if (chapter.along && chapters[at - 1]?.kind === "hubschrauber")
      return [{ who: "trage", from: 0, to: 1, legs: paths.fromLift(to) }];
    if (chapter.along)
      return from && here !== chapter.node
        ? [{ who, from: 0, to: 1, legs: paths.between(from, to) }]
        : [{ who, from: 0, to: 0, legs: [[paths.raise(to.stand)]] }];
    if (from && here !== chapter.node && needsCard(chapter.action ?? ""))
      return [
        ...stay,
        { who: "bote", from: 0, to: 1, legs: paths.between(from, to) },
      ];
    return stay;
  }

  if (chapter.kind === "stationaer") {
    const to = paths.placeOf(chapter.room ?? "");
    if (!to) return stay;
    if (chapters[at - 1]?.kind === "hubschrauber")
      return [{ who: "trage", from: 0, to: 1, legs: paths.fromLift(to) }];
    return from && here !== chapter.room
      ? [{ who: "bett", from: 0, to: 1, legs: paths.between(from, to) }]
      : [{ who: "bett", from: 0, to: 0, legs: [[paths.raise(to.stand)]] }];
  }

  if (chapter.kind === "heimweg") {
    const out = from ? flip(paths.enter(from)) : [];
    const foot = out.at(-1)?.at(-1);
    if (!foot) return [];
    out.at(-1)?.push(paths.road(foot, 700));
    return [{ who: "fuss", from: 0, to: 1, legs: out, leaves: true }];
  }

  const goal = paths.placeOf(goalOf(chapters, at) ?? "");
  if (chapter.kind === "hubschrauber") {
    const roof = paths.roof(goal);
    if (!roof) return [];
    return [
      { who: "heli", from: 0, to: 1, legs: [[roof.pad]], leaves: true },
      { who: "trage", ...UNLOAD, legs: [roof.walk], leaves: true },
    ];
  }
  const way = goal ? paths.enter(goal) : [];
  const foot = way[0]?.[0];
  if (!foot) return [];
  if (chapter.kind === "zufuss") {
    way[0]?.unshift(paths.road(foot, -520));
    return [{ who: "fuss", from: 0, to: 1, legs: way }];
  }
  const stop = paths.road(foot, -130);
  way[0]?.unshift(paths.road(foot, -215));
  return [
    {
      who: "wagen",
      from: 0,
      to: 0.3,
      legs: [[paths.road(foot, -1900), stop]],
      leaves: true,
    },
    {
      who: "wagen",
      from: 0.3,
      to: 1,
      legs: [[stop, stop, paths.road(foot, 2600)]],
      leaves: true,
    },
    { who: "trage", from: 0.32, to: 1, legs: way },
  ];
}

const JUMP = 160;
const lengthOf = (leg: readonly Step[]) =>
  leg.reduce((sum, p, i) => {
    const q = leg[i - 1];
    return q ? sum + Math.hypot(p.x - q.x, p.y - q.y, p.up - q.up) : sum;
  }, 0);

export interface Pose extends Step {
  turn: number;
  size: number;
  moving: boolean;
  /** Nummer der Strecke. */
  leg: number;
  /** Neigung der Nase und Drehzahl des Rotors. */
  pitch?: number;
  power?: number;
  /** Höhe über dem Landeplatz. */
  above?: number;
}

/** Lage einer Figur zum Anteil `share` des Kapitels; `undefined`, wenn sie nicht zu sehen ist. */
export function poseOf(
  { who, from, to, legs, leaves }: Walk,
  share: number,
): Pose | undefined {
  if (share < from || (leaves && share >= to)) return undefined;
  const pad = legs[0]?.[0];
  if (who === "heli" && pad) return flightAt(pad, share);
  const all = legs.map(lengthOf);
  const total =
    all.reduce((a, b) => a + b, 0) + JUMP * Math.max(legs.length - 1, 0);
  const part = to > from ? Math.min((share - from) / (to - from), 1) : 1;
  let left = total * part;
  let turn = 0;
  let pose: Pose = {
    ...(legs[0]?.[0] ?? { x: 0, y: 0, up: 0 }),
    turn,
    size: 1,
    moving: false,
    leg: 0,
  };
  for (const [n, leg] of legs.entries()) {
    if (n > 0) {
      // Durch die Haustür oder ins andere Stockwerk: verschwindet und taucht dort auf
      if (left < JUMP) {
        const size = Math.abs(1 - (2 * left) / JUMP);
        const there = leg[0];
        return left < JUMP / 2 || !there
          ? { ...pose, size, moving: false }
          : { ...there, turn, size, moving: false, leg: n };
      }
      left -= JUMP;
    }
    for (const [i, p] of leg.entries()) {
      const q = leg[i - 1] ?? p;
      const d = Math.hypot(p.x - q.x, p.y - q.y, p.up - q.up);
      if (d > 0) turn = -Math.atan2(p.y - q.y, p.x - q.x);
      const k = d > 0 ? Math.min(left / d, 1) : 1;
      pose = {
        x: q.x + (p.x - q.x) * k,
        y: q.y + (p.y - q.y) * k,
        up: q.up + (p.up - q.up) * k,
        turn,
        size: 1,
        moving: part < 1,
        leg: n,
      };
      if (left < d) return pose;
      left -= d;
    }
  }
  return pose;
}

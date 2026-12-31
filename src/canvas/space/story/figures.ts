import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box } from "../devices";
import { helicopter } from "./helicopter";
import type { Who } from "./story";

export interface Figure {
  group: THREE.Group;
  /** Lässt die Beine schwingen und die Rotoren laufen, `time` in Millisekunden; `undefined` steht still. */
  walk: (
    time: number | undefined,
    pose?: { power?: number; above?: number },
  ) => void;
}

export const SKIN = [0xe8c4a0, 0xb98260, 0x8a5a3c, 0xf0d2b4] as const;
export const HAIR = 0x4b3626;

const put = (
  group: THREE.Group,
  color: number,
  ...parts: THREE.BufferGeometry[]
) => {
  const mesh = new THREE.Mesh(
    mergeGeometries(parts),
    new THREE.MeshLambertMaterial({ color }),
  );
  group.add(mesh);
  return mesh;
};
/** Weicher Fleck statt eines Schattens: Der neu zu berechnen kostet je Bild zu viel. */
const spot = (group: THREE.Group, w: number, d: number) => {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2).scale(w, 1, d),
    new THREE.MeshBasicMaterial({
      color: 0,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  );
  mesh.position.y = 1.5;
  group.add(mesh);
};

function person(
  dress: number,
  skin: number,
  trousers = dress,
  mark?: { color: number; parts: THREE.BufferGeometry[] },
): Figure {
  const group = new THREE.Group();
  const legs = [-6, 6].map((z) => {
    const leg = put(group, trousers, box(9, 28, 8, 0, -28));
    leg.position.set(0, 30, z);
    return leg;
  });
  put(
    group,
    dress,
    new THREE.CapsuleGeometry(12, 22, 4, 10).translate(0, 48, 0),
  );
  put(group, skin, new THREE.SphereGeometry(10, 14, 10).translate(0, 77, 0));
  put(
    group,
    HAIR,
    new THREE.SphereGeometry(10.6, 14, 8, 0, 7, 0, 1.35).translate(-0.8, 78, 0),
  );
  if (mark) put(group, mark.color, ...mark.parts);
  spot(group, 16, 13);
  return {
    group,
    walk: (time) => {
      const swing = time === undefined ? 0 : Math.sin(time * 0.009) * 0.5;
      legs.forEach((leg, i) => {
        leg.rotation.z = i ? -swing : swing;
      });
    },
  };
}

/** Bett mit Patient, begleitet vom Rettungsdienst oder einer Pflegekraft. */
function bed(rescue: boolean): Figure {
  const group = new THREE.Group();
  put(group, 0xffffff, box(86, 7, 34, 0, 30));
  put(group, 0x4f79a8, box(50, 9, 32, 13, 37));
  put(
    group,
    SKIN[0],
    new THREE.SphereGeometry(9, 14, 10).translate(-31, 46, 0),
  );
  put(
    group,
    HAIR,
    new THREE.SphereGeometry(9.6, 14, 8, 0, 7, 0, 1.35)
      .rotateZ(1.2)
      .translate(-32, 46, 0),
  );
  put(
    group,
    0x66707a,
    ...[-36, 36].flatMap((x) =>
      [-12, 12].flatMap((z) => [
        box(4, 24, 4, x, 7, z),
        box(10, 10, 4, x, 0, z),
      ]),
    ),
  );
  spot(group, 50, 24);
  const crew = rescue
    ? SKIN.slice(1, 3).map((skin) => person(0xd9502e, skin, 0xb23c20))
    : [person(0x5fa8a0, SKIN[3])];
  crew.forEach((c, i) => {
    c.group.position.set(i ? 18 : -62, 0, i ? 34 : 0);
    group.add(c.group);
  });
  return {
    group,
    walk: (time) => {
      for (const c of crew) {
        c.walk(time);
        // Am Ziel übernimmt das Personal des Arbeitsplatzes
        c.group.visible = time !== undefined;
      }
    },
  };
}

function van(): Figure {
  const group = new THREE.Group();
  put(group, 0xf7f3ea, box(162, 68, 62, 0, 14));
  put(group, 0x51626b, box(32, 27, 63.5, 64, 46));
  put(group, 0xd6402b, box(163, 11, 63.5, 0, 30));
  put(group, 0xd6402b, box(8, 27, 65, -24, 46), box(27, 8, 65, -24, 55.5));
  // Blaulicht ohne Blinken, das könnte Menschen mit Epilepsie schaden
  put(group, 0x2f7fe0, box(22, 11, 40, 35, 82));
  put(
    group,
    0x2e2b25,
    ...[-49, 49].map((x) =>
      new THREE.CylinderGeometry(14, 14, 66, 12)
        .rotateX(Math.PI / 2)
        .translate(x, 14, 0),
    ),
  );
  spot(group, 97, 46);
  return { group, walk: () => undefined };
}

export function figureOf(who: Who): Figure {
  switch (who) {
    case "wagen":
      return van();
    case "heli":
      return helicopter();
    case "trage":
    case "bett":
      return bed(who === "trage");
    case "fuss":
      return person(0x4f79a8, SKIN[0], 0x4a4a4c);
    case "bote":
      // Trägt die Gesundheitskarte vor sich
      return person(0x5fa8a0, SKIN[1], 0x5fa8a0, {
        color: 0x2f8fd0,
        parts: [box(3, 13, 20, 17, 44)],
      });
  }
}

/** Person am Arbeitsplatz, in der Verwaltung ohne Kittel; `n` wechselt die Hautfarbe. */
export const staffOf = (office: boolean, n: number) =>
  person(
    office ? 0x8a6f9c : 0xfbfbf8,
    SKIN[n % SKIN.length] ?? SKIN[0],
    office ? 0x4a4a4c : 0xdfe3e2,
  );

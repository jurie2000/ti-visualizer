import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { box } from "../devices";

/** Rettungshubschrauber, Nase nach +x. Ohne Blinklicht und ohne das geschützte Rote Kreuz. */
export function helicopter() {
  const group = new THREE.Group();
  // Eigene Gruppe, die Figur selbst dreht und skaliert die Szene
  const craft = new THREE.Group();
  craft.scale.setScalar(0.78);
  group.add(craft);
  const put = (
    color: number,
    parts: THREE.BufferGeometry[],
    side: THREE.Side = THREE.FrontSide,
  ) => {
    const mesh = new THREE.Mesh(
      mergeGeometries(parts),
      new THREE.MeshLambertMaterial({ color, side }),
    );
    craft.add(mesh);
    return mesh;
  };
  /** Streifen des Rumpfs. */
  const hull = (r: number, ...arc: [number?, number?, number?, number?]) =>
    new THREE.SphereGeometry(r, 18, 12, ...arc)
      .scale(1.75, 0.95, 0.88)
      .translate(8, 66, 0);
  put(0xf7f3ea, [
    hull(44),
    new THREE.CylinderGeometry(9, 21, 150, 10)
      .rotateZ(Math.PI / 2)
      .translate(-128, 82, 0),
    box(70, 20, 40, -12, 100),
    new THREE.CylinderGeometry(30, 30, 9, 18, 1, true)
      .rotateX(Math.PI / 2)
      .translate(-212, 92, 0),
  ]);
  put(0xd6402b, [
    hull(44.8, 0, Math.PI * 2, 1.62, 0.3),
    box(34, 62, 6, -205, 92),
    box(44, 5, 78, -168, 84),
  ]);
  put(
    0x51626b,
    [hull(44.9, Math.PI * 0.68, Math.PI * 0.64, 0.85, 0.72)],
    THREE.DoubleSide,
  );
  put(0x4a4f55, [
    box(150, 5, 6, 8, 0, -36),
    box(150, 5, 6, 8, 0, 36),
    ...[-28, 44].flatMap((x) =>
      [-1, 1].map((s) =>
        new THREE.CylinderGeometry(3, 3, 42, 6)
          .rotateX(s * -0.38)
          .translate(x, 20, s * 28),
      ),
    ),
    new THREE.CylinderGeometry(5, 5, 30, 8).translate(-8, 126, 0),
  ]);
  const rotor = put(
    0x3a3a3c,
    [0, 1, 2, 3].map((i) => box(168, 3, 13, 88).rotateY((i * Math.PI) / 2)),
  );
  rotor.position.set(-8, 142, 0);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(172, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x3a3a3c,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  rotor.add(disc);
  const tail = put(0x3a3a3c, [
    box(50, 2, 6).rotateX(Math.PI / 2),
    box(6, 2, 50).rotateX(Math.PI / 2),
  ]);
  tail.position.set(-212, 92, 0);
  // Weicher Fleck auf dem Landeplatz, wie bei den Figuren
  const shade = new THREE.Mesh(
    new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2).scale(88, 1, 50),
    new THREE.MeshBasicMaterial({
      color: 0,
      transparent: true,
      depthWrite: false,
    }),
  );
  group.add(shade);
  let last: number | undefined;
  return {
    group,
    walk: (
      time: number | undefined,
      { power = 0, above = 0 }: { power?: number; above?: number } = {},
    ) => {
      const dt = Math.min(((time ?? 0) - (last ?? time ?? 0)) / 1000, 0.1);
      last = time;
      rotor.rotation.y += dt * power * 22;
      tail.rotation.z += dt * power * 37;
      disc.material.opacity = 0.13 * power;
      shade.position.y = 2 - above;
      shade.material.opacity = Math.max(0.24 - above * 0.002, 0);
    },
  };
}

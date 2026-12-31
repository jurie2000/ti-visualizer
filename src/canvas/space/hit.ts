import type { MouseEvent } from "react";
import * as THREE from "three";
import type { Topology } from "../../schema";
import { DEVICE } from "./devices";
import type { SpaceLabel } from "./labels";

/** Strahl durch die Stelle unter dem Mauszeiger. */
export const rayOf = (e: MouseEvent, camera: THREE.Camera) => {
  const box = e.currentTarget.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  // Kabel sind schmal: etwas Spielraum in Pixeln
  ray.params.Line2 = { threshold: 6 };
  ray.setFromCamera(
    new THREE.Vector2(
      ((e.clientX - box.left) / box.width) * 2 - 1,
      1 - ((e.clientY - box.top) / box.height) * 2,
    ),
    camera,
  );
  return ray;
};
/** Sichtbares Gerät bis 18 Pixel neben dem Zeiger, kleine Geräte träfe man sonst schwer. */
const nearby = (
  e: MouseEvent,
  camera: THREE.Camera,
  reach: number,
  labels: readonly SpaceLabel[],
) => {
  const box = e.currentTarget.getBoundingClientRect();
  let best = 18;
  let id: string | undefined;
  for (const { id: own, kind, anchors } of labels) {
    const [anchor] = anchors;
    if (kind !== "node" || !anchor) continue;
    const at = anchor.clone().setY(anchor.y - 14 - DEVICE.h / 2);
    // Was hinter Wand oder Boden steht, zählt nicht
    if (camera.position.distanceTo(at) > reach + 150) continue;
    const p = at.project(camera);
    const away = Math.hypot(
      box.left + ((p.x + 1) / 2) * box.width - e.clientX,
      box.top + ((1 - p.y) / 2) * box.height - e.clientY,
    );
    if (away >= best) continue;
    best = away;
    id = own;
  }
  return id;
};
/** Element unter dem Mauszeiger und die getroffene Stelle. */
export const hitAt = (
  e: MouseEvent,
  {
    camera,
    built,
    shell,
    labels,
    nodes,
  }: {
    camera: THREE.Camera | undefined;
    built: THREE.Group | undefined;
    shell: THREE.Group | undefined;
    labels: readonly SpaceLabel[];
    nodes: Topology["nodes"];
  },
) => {
  if (!camera || !built) return undefined;
  const walls = shell?.children.filter((o) => o.visible) ?? [];
  const found = rayOf(e, camera).intersectObjects([built, ...walls])[0];
  const id = found && String(found.object.userData["id"]);
  const near = nodes.some((n) => n.id === id)
    ? undefined
    : nearby(e, camera, found?.distance ?? Infinity, labels);
  if (near) return { id: near, point: found?.point, wall: false };
  return (
    found && {
      id: String(id),
      point: found.point,
      wall: walls.includes(found.object),
    }
  );
};

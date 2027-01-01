import * as THREE from "three";
import { isNarrow } from "../../ui/narrow";
import { margins } from "../fit";

/** So breit ist eine Leiste in den Rändern aus `margins` schon enthalten. */
const RAIL = 84;

/** Freie Fläche neben Begleitkarte (#363), Inseln, offenen Menüs (M-15) und den Leisten, `x` und `y` ihre Mitte neben der Bildmitte. */
export function freeArea(canvas: HTMLElement) {
  const { clientWidth, clientHeight } = canvas;
  const at = canvas.getBoundingClientRect();
  const find = (selector: string) =>
    document.querySelector<HTMLElement>(selector);
  const panel = (side: string) => {
    const bar = find(`.tiv-side--${side}[data-open="true"]`);
    const card = bar?.querySelector("aside")?.offsetWidth ?? 0;
    // Neben der ausgeklappten Leiste steht die Karte weiter innen (M-20)
    return bar?.dataset["expanded"] === "true"
      ? card + bar.offsetWidth - RAIL
      : card;
  };
  const free = margins();
  const left = free.left + panel("left");
  const right = free.right + panel("right");
  const over = find(".tiv-floorbar, .tiv-viewer__top")?.getBoundingClientRect();
  const under = find(
    ".tiv-space__bars, .tiv-viewer__bar",
  )?.getBoundingClientRect();
  const top = over?.height ? over.bottom - at.top : isNarrow() ? 0 : free.top;
  const bottom = under?.height ? at.bottom - under.top : 0;
  return {
    w: clientWidth - left - right,
    h: clientHeight - top - bottom,
    x: (left - right) / 2,
    y: (top - bottom) / 2,
  };
}

/** Rand für Namen, höchstens ein Zehntel je Seite: der Inhalt füllt mindestens 80 Prozent. */
const MARGIN = { x: 80, y: 40 };

/**
 * Kleinster Abstand und Blickpunkt, bei denen alle Kästen in die freie Fläche passen.
 * Eine Kugel um alles ließe bei flachen, breiten Szenen die Hälfte leer (#443).
 */
export function fitBoxes(
  boxes: readonly THREE.Box3[],
  view: { around: number; down: number },
  /** Steigung des Sichtkegels je Pixel neben der Mitte. */
  slope: number,
  free: { w: number; h: number },
) {
  const back = new THREE.Vector3().setFromSphericalCoords(
    1,
    view.down,
    view.around,
  );
  const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
  const up = back.clone().cross(right);
  const wide = slope * (free.w / 2 - Math.min(MARGIN.x, free.w / 10));
  const high = slope * (free.h / 2 - Math.min(MARGIN.y, free.h / 10));
  const points = boxes.flatMap(({ min, max }) =>
    [min.x, max.x].flatMap((x) =>
      [min.y, max.y].flatMap((y) =>
        [min.z, max.z].map((z) => {
          const p = new THREE.Vector3(x, y, z);
          return { x: p.dot(right), y: p.dot(up), z: p.dot(back) };
        }),
      ),
    ),
  );
  const most = (of: (p: { x: number; y: number; z: number }) => number) =>
    points.reduce((m, p) => Math.max(m, of(p)), -Infinity);
  const [r, l] = [most((p) => p.x + wide * p.z), most((p) => wide * p.z - p.x)];
  const [t, b] = [most((p) => p.y + high * p.z), most((p) => high * p.z - p.y)];
  const depth = (most((p) => p.z) - most((p) => -p.z)) / 2;
  return {
    target: right
      .multiplyScalar((r - l) / 2)
      .addScaledVector(up, (t - b) / 2)
      .addScaledVector(back, depth),
    distance: Math.max((r + l) / (2 * wide), (t + b) / (2 * high)) - depth,
  };
}

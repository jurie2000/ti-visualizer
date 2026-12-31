import * as THREE from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import type { Spot } from "../../engine/space";
import { corridorPaths } from "../../engine/zones";
import type { Catalog, Point, Topology } from "../../schema";
import { NODE_SIZE } from "../../ui/deviceStyle";
import { describeEdge } from "../../engine/edgeKind";
import { colorOf } from "./build";

/** Kabel liegen knapp über dem Boden, Funk läuft auf Höhe der Geräte. */
const LAID = 9;
const AIR = 40;
/** Einheiten im Raum je Pixel der Strichart. */
const DASH_SCALE = 4;

const toVector = (s: Spot, lift: number) =>
  new THREE.Vector3(s.x, s.up + lift, s.y);

/** Weg jeder Verbindung im Raum (R-6): durch Flur, Steigschacht und Hausanschluss, Funk direkt. */
export function cableRoutes(
  topology: Topology,
  catalog: Catalog,
  at: (p: Point) => Spot,
) {
  // Eigene Gelenkpunkte gelten der Linie im Plan, durch ein Gebäude führt der Flur
  const paths = corridorPaths(
    {
      ...topology,
      edges: topology.edges.map((e) => ({ ...e, waypoints: [] })),
    },
    NODE_SIZE,
  );
  const nodes = new Map(topology.nodes.map((n) => [n.id, n.position]));
  return topology.edges.flatMap((edge) => {
    const [a, b] = edge.ends.map((end) => nodes.get(end.node));
    if (!a || !b) return [];
    const { kind } = describeEdge(edge, topology, catalog);
    const via =
      kind === "wlan" ? [] : (paths.get(edge.id) ?? edge.waypoints ?? []);
    const middle = (p: Point) => ({
      x: p.x + NODE_SIZE.width / 2,
      y: p.y + NODE_SIZE.height / 2,
    });
    const lift = kind === "wlan" ? AIR : LAID;
    return [
      {
        edge,
        kind,
        points: [middle(a), ...via, middle(b)].map((p) =>
          toVector(at(p), lift),
        ),
      },
    ];
  });
}
export type CableRoute = ReturnType<typeof cableRoutes>[number];

/** Zerlegt einen Linienzug nach dem Muster `dash` (Strich, Lücke, …) in Strecken. */
export function dashed(
  points: readonly THREE.Vector3[],
  dash: readonly number[],
): number[] {
  const out: number[] = [];
  let part = 0;
  let left = dash[0] ?? Infinity;
  points.slice(1).forEach((to, i) => {
    const from = points[i];
    if (!from) return;
    const length = from.distanceTo(to);
    for (let done = 0; done < length;) {
      const step = Math.min(left, length - done);
      if (part % 2 === 0)
        for (const d of [done, done + step])
          out.push(
            ...from
              .clone()
              .lerp(to, d / length)
              .toArray(),
          );
      done += step;
      left -= step;
      if (left <= 0) {
        part = (part + 1) % dash.length;
        left = dash[part] ?? Infinity;
      }
    }
  });
  return out;
}

/** Verbindungen mit Farbe, Breite und Strichart aus dem Plan (R-6). */
export function buildCables(
  routes: readonly CableRoute[],
  weight: (id: string) => number,
): THREE.Group {
  const root = new THREE.Group();
  const css = getComputedStyle(document.documentElement);
  for (const { edge, kind, points } of routes) {
    // Kabel aus dem Gewählten hinaus bleiben kräftig, in ein ausgeblendetes Stockwerk führen sie blass
    const ends = edge.ends.map((end) => weight(end.node));
    if (ends.every((w) => w === 0)) continue;
    const opacity = ends.includes(0) ? 0.2 : Math.max(...ends);
    const token = (name: string) =>
      css.getPropertyValue(`--tiv-edge-${kind}${name}`).trim();
    const dash = token("-dash")
      .split(/\s+/)
      .map((n) => Number(n) * DASH_SCALE)
      .filter((n) => n > 0);
    const line = new LineSegments2(
      new LineSegmentsGeometry().setPositions(dashed(points, dash)),
      new LineMaterial({
        color: colorOf(
          edge.fault ? "var(--tiv-error-bd)" : `var(--tiv-edge-${kind})`,
        ),
        linewidth: Number(token("-width")) || 2,
        transparent: opacity < 1,
        opacity,
      }),
    );
    line.userData = { id: edge.id, cable: true };
    root.add(line);
  }
  return root;
}

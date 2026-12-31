import * as THREE from "three";
import { DEFAULT_DOOR, DOOR, doorAt, nextFloor } from "../../engine/zones";
import { rotate, type Spot } from "../../engine/space";
import type { Point, Topology, Zone } from "../../schema";
import { deviceShape, serviceShape, shapeOf, type Service } from "./devices";
import { furnish } from "./furniture";
import { categoryColor, zoneColor } from "../../ui/deviceStyle";
import { ACCESS_SIZE, NODE_SIZE } from "../../engine/sizes";

/** Maße im Raum, in Plankoordinaten. */
export const WALL = 96;
export const SLAB = 18;

/** Löst eine CSS-Farbe im aktuellen Farbschema auf. */
export function colorOf(css: string) {
  const probe = document.createElement("i");
  probe.style.color = css;
  document.body.append(probe);
  const color = new THREE.Color(getComputedStyle(probe).color);
  probe.remove();
  return color;
}

export interface SpaceModel {
  topology: Topology;
  at: (p: Point) => Spot;
  /** Kategorie und Symbol eines Gerätetyps bestimmen Farbe und Form. */
  look: (type: string) => { category: string; icon: string } | undefined;
  /** Deckkraft eines Elements: 1 kräftig, dazwischen blass, 0 ausgeblendet (R-5). */
  weight: (id: string) => number;
  /** Betriebsgebäude statt eines Geräts, je ID (R-17). */
  services?: ReadonlyMap<string, Service>;
  /** Höhe der Wände im Haus eines Elements. */
  wallOf?: (id: string) => number;
}

/** Baut Gebäude, Räume und Geräte als Szene (R-2 bis R-4). Jedes Netz trägt die ID seines Elements in `userData`. */
export function buildSpace({
  topology,
  at,
  look,
  weight,
  services,
  wallOf = () => WALL,
}: SpaceModel): THREE.Group {
  const root = new THREE.Group();
  const colors = new Map<string, THREE.Color>();
  const color = (css: string) => {
    const known = colors.get(css) ?? colorOf(css);
    colors.set(css, known);
    return known.clone();
  };
  const paint = (c: THREE.Color, opacity: number) =>
    new THREE.MeshLambertMaterial({
      color: c,
      transparent: opacity < 1,
      opacity,
      // Wände werfen nur dort Schatten, wo man sie sieht (R-4)
      shadowSide: THREE.FrontSide,
      // Blasses verdeckt nichts
      depthWrite: opacity >= 1,
    });
  /** Setzt ein Netz mit Abstand `dx`, `dy` zu `by` und dreht es mit dessen Gebäude (R-10). */
  const add = (
    id: string,
    shape: THREE.BufferGeometry,
    material: THREE.Material | THREE.Material[],
    by: Spot,
    up: number,
    dx = 0,
    dy = 0,
  ) => {
    const mesh = new THREE.Mesh(shape, material);
    const d = rotate({ x: dx, y: dy }, by.turn);
    mesh.position.set(by.x + d.x, by.up + up, by.y + d.y);
    mesh.rotation.y = -by.turn;
    mesh.userData = { id };
    // Blasses wirft keinen Schatten (R-12)
    mesh.castShadow = [material].flat().every((m) => m.opacity >= 1);
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number) =>
    new THREE.BoxGeometry(w, h, d);
  const middle = (z: Zone) =>
    at({ x: z.area.x + z.area.w / 2, y: z.area.y + z.area.h / 2 });

  const floor = (z: Zone, opacity: number) => {
    const { w, h } = z.area;
    const ground = color("var(--color-neutral-300)");
    // Neutral ist die Vorgabe, damit bestehende Szenen gleich aussehen
    if (z.tone !== "neutral") ground.lerp(color(zoneColor(z.tone)), 0.3);
    const top = paint(ground, opacity);
    const side = paint(color("var(--color-neutral-500)"), opacity);
    // Oberseite hell, Stirnseiten dunkel
    add(
      z.id,
      box(w, SLAB, h),
      [side, side, top, side, side, side],
      middle(z),
      -SLAB / 2,
    );
    if (z.access) access(z, opacity);
  };

  /** Treppenhaus oder Fahrstuhl rechts hinten am Stockwerk (B-15), bis zum nächsten Stockwerk. */
  const access = (z: Zone, opacity: number) => {
    const by = middle(z);
    const above = nextFloor(topology.zones, z, 1);
    const rise = above && weight(above.id) > 0 ? middle(above).up - by.up : 0;
    const s = ACCESS_SIZE;
    const [cx, cy] = [(z.area.w + s) / 2, -(z.area.h - s) / 2];
    const solid = () => paint(color("var(--color-neutral-600)"), opacity);
    add(z.id, box(s, SLAB, s), solid(), by, -SLAB / 2, cx, cy);
    add(
      z.id,
      box(s, rise || WALL, s),
      paint(color("var(--color-neutral-600)"), 0.16 * opacity),
      by,
      (rise || WALL) / 2,
      cx,
      cy,
    );
    if (z.access === "fahrstuhl")
      add(
        z.id,
        box(s * 0.7, WALL * 0.9, s * 0.7),
        solid(),
        by,
        WALL * 0.45,
        cx,
        cy,
      );
    // Zwei gegenläufige Treppenläufe
    else if (rise)
      for (let i = 0; i < 12; i++) {
        const back = i >= 6;
        add(
          z.id,
          box(s * 0.42, 8, s / 7),
          solid(),
          by,
          ((i + 1) * rise) / 12,
          cx + (back ? s : -s) * 0.23,
          cy + s * (back ? -0.4 + (i - 6) * 0.15 : 0.4 - i * 0.15),
        );
      }
  };

  /** Eigene Bodenfarbe, Wände und offene Tür unterscheiden die Räume (R-3). */
  const room = (z: Zone, opacity: number) => {
    const { w, h } = z.area;
    const by = middle(z);
    const tone = color(zoneColor(z.tone));
    const ground = color("var(--color-neutral-100)").lerp(tone, 0.3);
    add(z.id, box(w, 3, h), paint(ground, opacity), by, 1.5);
    const wallColor = color("var(--color-neutral-400)").lerp(tone, 0.4);
    // Blasser als Geräte, ein Klick darauf wählt den Raum
    const wood = color("var(--color-neutral-400)").lerp(ground, 0.35);
    const top = wood.clone().lerp(new THREE.Color(0xffffff), 0.3);
    for (const { form, x, y, turn } of furnish(z, topology.nodes.map(centre)))
      add(
        z.id,
        shapeOf(form()),
        [paint(wood, opacity), paint(top, opacity)],
        by,
        3,
        x,
        y,
      ).rotation.y += turn;
    const door = z.door ?? DEFAULT_DOOR;
    const wall = wallOf(z.id);
    for (const [side, length, turn, dx, dy] of [
      ["top", w, 0, 0, -h / 2],
      ["bottom", w, Math.PI, 0, h / 2],
      ["left", h, Math.PI / 2, -w / 2, 0],
      ["right", h, -Math.PI / 2, w / 2, 0],
    ] as const) {
      /** Wandstück von `from` bis `to`, im Plan von links oder oben gemessen; nur von innen sichtbar, so verdeckt die vordere Wand nichts (R-4). */
      const piece = (from: number, to: number, height: number, lift = 0) => {
        const along = (from + to - length) / 2;
        const flat = side === "top" || side === "bottom";
        add(
          z.id,
          new THREE.PlaneGeometry(to - from, height),
          paint(wallColor, opacity),
          by,
          lift + height / 2,
          dx + (flat ? along : 0),
          dy + (flat ? 0 : along),
        ).rotation.y += turn;
      };
      if (side !== door.side || length < DOOR * 2) {
        piece(0, length, wall);
        continue;
      }
      const from = doorAt(length, door.at);
      piece(0, from, wall);
      piece(from + DOOR, length, wall);
      piece(from, from + DOOR, wall - WALL * 0.8, WALL * 0.8);
      // Offenes Türblatt, von beiden Seiten sichtbar: zeigt den Eingang auch, wenn die Wand ausgeblendet ist
      const flat = side === "top" || side === "bottom";
      const inward = side === "top" || side === "left" ? 1 : -1;
      const hinge = from - length / 2;
      add(
        z.id,
        flat ? box(4, WALL * 0.8, DOOR) : box(DOOR, WALL * 0.8, 4),
        paint(color("var(--color-neutral-700)"), opacity),
        by,
        WALL * 0.4,
        dx + (flat ? hinge : (inward * DOOR) / 2),
        dy + (flat ? (inward * DOOR) / 2 : hinge),
      );
    }
  };

  /** Mitte eines Geräts im Plan. */
  const centre = ({ position: p }: Topology["nodes"][number]) => ({
    x: p.x + NODE_SIZE.width / 2,
    y: p.y + NODE_SIZE.height / 2,
  });
  for (const z of topology.zones) {
    const opacity = weight(z.id);
    if (opacity === 0 || z.kind === "gebaeude") continue;
    if (z.kind === "stockwerk") floor(z, opacity);
    else if (z.kind === "raum") room(z, opacity);
    else {
      const round = z.shape === "ellipse";
      const plate = add(
        z.id,
        round ? new THREE.CylinderGeometry(0.5, 0.5, 2, 48) : box(1, 2, 1),
        paint(color(zoneColor(z.tone)), 0.22 * opacity),
        middle(z),
        4,
      );
      plate.scale.set(z.area.w, 1, z.area.h);
    }
  }
  for (const n of topology.nodes) {
    const opacity = weight(n.id);
    if (opacity === 0) continue;
    const by = at(centre(n));
    const { category = "", icon = "" } = look(n.type) ?? {};
    const own = color(categoryColor(category));
    const light = own.clone().lerp(new THREE.Color(0xffffff), 0.75);
    const service = services?.get(n.id);
    if (service) {
      const plaster = color("var(--color-neutral-300)").lerp(
        new THREE.Color(0xffffff),
        0.3,
      );
      add(
        n.id,
        serviceShape(service),
        [paint(plaster, opacity), paint(own, opacity)],
        by,
        -SLAB - 3,
      );
      continue;
    }
    add(
      n.id,
      deviceShape(icon),
      [paint(own, opacity), paint(light, opacity)],
      by,
      4,
    );
  }
  return root;
}

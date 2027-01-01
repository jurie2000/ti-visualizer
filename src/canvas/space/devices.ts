import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Größtes Maß eines Geräts, in Plankoordinaten. */
export const DEVICE = { w: 84, h: 66, d: 64 };

/** Teile einer Form, auf dem Boden stehend, Vorderseite nach unten im Plan. */
export interface Form {
  /** In der Farbe der Kategorie. */
  body: THREE.BufferGeometry[];
  /** Heller abgesetzt: Bildschirm, Anschlüsse, Kartenschlitz. */
  detail: THREE.BufferGeometry[];
}

const { w: W, h: H, d: D } = DEVICE;

/** Quader mit der Mitte bei `x`, `z`, unten auf Höhe `y`. */
export const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) =>
  new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
const row = <T>(n: number, make: (i: number) => T) =>
  Array.from({ length: n }, (_, i) => make(i - (n - 1) / 2));

const screen = (): Form => ({
  body: [box(36, 4, 28), box(8, 16, 8), box(W, 50, 6, 0, 16)],
  detail: [box(W - 8, 42, 1, 0, 20, 3.5)],
});
const rack = (): Form => ({
  body: [box(50, H, 56)],
  detail: row(4, (i) => box(40, 6, 1, 0, H / 2 + i * 14 - 3, 28.5)),
});
/** Flaches Gerät mit Anschlüssen an der Vorderseite. */
const flat = (): Form => ({
  body: [box(W, 20, 52)],
  detail: row(6, (i) => box(8, 8, 1, i * 12, 6, 26.5)),
});
const radio = (): Form => ({
  body: [box(W - 12, 16, 46), ...row(2, (i) => box(4, 46, 4, i * 56, 16, -18))],
  detail: row(4, (i) => box(6, 5, 1, i * 12, 5, 23.5)),
});
/** Schräges Pult mit Anzeige und gesteckter Karte. */
const terminal = (): Form => {
  const lean = (g: THREE.BufferGeometry) => g.rotateX(0.35);
  return {
    body: [box(54, 14, D - 8, 0, 0, 0), lean(box(54, 18, D - 4, 0, 14))],
    detail: [
      lean(box(42, 1, 18, 0, 32, -16)),
      lean(box(34, 1, 20, 0, 32, 10)),
      box(30, 2, 14, 0, 5, D / 2),
    ],
  };
};
const tablet = (): Form => {
  const lean = (g: THREE.BufferGeometry) => g.rotateX(-0.4).translate(0, 4, -8);
  return {
    body: [box(30, 4, 34), lean(box(48, 58, 5))],
    detail: [lean(box(42, 50, 1, 0, 4, 3))],
  };
};
const cloud = (): Form => ({
  body: (
    [
      [-24, 24, 19],
      [2, 34, 27],
      [26, 24, 18],
    ] as const
  ).map(([x, y, r]) => new THREE.SphereGeometry(r, 20, 14).translate(x, y, 0)),
  // Der Sockel trägt den Umriss, Kugeln haben keine Kanten
  detail: [
    new THREE.CylinderGeometry(W / 2, W / 2, 5, 32)
      .scale(1, 1, 0.6)
      .translate(0, 2.5, 0),
  ],
});
/** Dienst ohne eigenes Gerät. */
const block = (): Form => ({
  body: [box(W - 8, 34, D - 8)],
  detail: [box(W - 24, 5, 1, 0, 20, D / 2 - 3.5)],
});

/** Form je Katalogsymbol (R-3), alles Übrige ist ein flacher Block. */
const FORMS: Record<string, () => Form> = {
  screen,
  scan: screen,
  flask: screen,
  server: rack,
  sw: flat,
  router: flat,
  gate: flat,
  shield: flat,
  wrouter: radio,
  wifi: radio,
  term: terminal,
  nfc: terminal,
  tablet,
  cloud,
  globe: cloud,
};

/** Ein Netz mit zwei Materialgruppen: Gehäuse, Abgesetztes. */
export function shapeOf({ body, detail }: Form): THREE.BufferGeometry {
  const parts = [body, detail].map((list) => mergeGeometries(list));
  const shape = mergeGeometries(parts, true);
  for (const g of [...body, ...detail, ...parts]) g.dispose();
  return shape;
}

export const deviceShape = (icon: string) => shapeOf((FORMS[icon] ?? block)());

/** Betriebsgebäude eines Dienstes (R-17) mit seiner Höhe. */
export interface Service {
  form: "tower" | "gate" | "office";
  height: number;
}

/** Zentrales Netz, Zugang zur TI, Fachdienste und Krankenkasse; `undefined` für Geräte vor Ort. */
export function serviceOf(type: string, category: string): Service | undefined {
  if (type === "zentral") return { form: "tower", height: 62 };
  if (type === "gateway" || type === "konrz" || type === "vpn")
    return { form: "gate", height: 74 };
  if (type === "kk") return { form: "office", height: 150 };
  if (category === "service") return { form: "office", height: 112 };
  return category === "zentral" || category === "ti2"
    ? { form: "office", height: 90 }
    : undefined;
}

/** Hell verputzt, abgesetzt ist die Farbe der Kategorie. */
export function serviceShape({ form, height: h }: Service) {
  if (form === "tower")
    return shapeOf({
      body: [new THREE.CylinderGeometry(50, 54, h, 28).translate(0, h / 2, 0)],
      detail: [14, 34, 54].map((y) =>
        new THREE.CylinderGeometry(56, 56, 8, 28).translate(0, y, 0),
      ),
    });
  if (form === "gate")
    return shapeOf({
      body: [box(26, h, 70, -40), box(26, h, 70, 40)],
      detail: [
        box(112, 18, 78, 0, h - 14),
        box(4, h - 18, 72, -26, 1),
        box(4, h - 18, 72, 26, 1),
      ],
    });
  const bands = row(Math.floor((h - 50) / 16), (i) => i).map((i) => {
    const y = (h + 16) / 2 + i * 16;
    return [box(82, 5, 87, 0, y), box(103, 5, 66, 0, y)];
  });
  return shapeOf({
    body: [box(100, h, 84)],
    detail: [box(106, 12, 90, 0, h - 10), box(28, 34, 88), ...bands.flat()],
  });
}

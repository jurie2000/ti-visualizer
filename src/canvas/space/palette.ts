import * as THREE from "three";

/** Löst eine CSS-Farbe im aktuellen Farbschema auf. */
export function colorOf(css: string) {
  const probe = document.createElement("i");
  probe.style.color = css;
  document.body.append(probe);
  const color = new THREE.Color(getComputedStyle(probe).color);
  probe.remove();
  return color;
}

/** Dunkles Farbschema: In der 3D-Ansicht ist es dann Abend (R-16). */
export const isDark = () =>
  colorOf("var(--color-bg)").getHSL({ h: 0, s: 0, l: 0 }).l < 0.5;

/** Straßen und Wege der eigenen Häuser und der Umgebung (R-16, R-18). */
export const streetColors = () =>
  isDark()
    ? { kerb: 0x5e574d, road: 0x3a3733, line: 0x8c8474, path: 0x4a443c }
    : { kerb: 0xb9b1a4, road: 0xd9d0c1, line: 0xfffaf0, path: 0xe6dcc8 };

import { MathUtils } from "three";
import type { Point } from "../../../schema";

const { clamp, lerp, smoothstep } = MathUtils;

/** Zeiten des Kapitels als Anteil: gelandet, Trage unterwegs, Abflug. */
const LANDED = 0.36;
export const UNLOAD = { from: 0.47, to: 0.74 };
const LEAVES = 0.82;
/** Woher er kommt, ab dem Landeplatz. */
const FROM = { x: 3900, y: -1300 };

/** Lage im Anflug, auf dem Landeplatz und im Abflug (S-6). */
export function flightAt(pad: Point & { up: number }, share: number) {
  const into = Math.min(share / LANDED, 1);
  const out = clamp((share - LEAVES) / (1 - LEAVES), 0, 1);
  const glide = 1 - (1 - Math.min(into / 0.78, 1)) ** 2.2;
  const course = Math.atan2(-FROM.y, -FROM.x);
  const gone = out ** 2 * 3600;
  const above =
    (1 - smoothstep(into, 0.45, 1)) * 900 + smoothstep(out, 0, 0.75) * 950;
  // Vor dem Aufsetzen hebt er die Nase, beim Abflug senkt er sie
  const flare =
    lerp(-0.1, 0.13, smoothstep(into, 0.3, 0.66)) *
    (1 - smoothstep(into, 0.72, 0.95));
  // Der Rotor läuft nach der Landung aus und vor dem Abflug wieder an
  const idle = clamp((share - LANDED) / 0.1, 0, 1);
  return {
    x: pad.x + FROM.x * (1 - glide) + Math.cos(course) * gone,
    y: pad.y + FROM.y * (1 - glide) + Math.sin(course) * gone,
    up: pad.up + above,
    above,
    turn: -course,
    pitch: flare - smoothstep(out, 0.1, 0.4) * 0.16,
    power: Math.max(1 - idle, smoothstep(share, LEAVES - 0.12, LEAVES)),
    size: 1,
    moving: true,
    leg: 0,
  };
}

import { Package, PackageX } from "lucide-react";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { stepDelayMs } from "../../engine/flow/player";
import { useSim } from "../../store";
import type { CableRoute } from "./cables";

/** Punkt auf dem Linienzug, `share` von 0 (Anfang) bis 1 (Ende). */
export function pointAlong(points: readonly THREE.Vector3[], share: number) {
  const parts = points.slice(1).map((to, i) => {
    const from = points[i] ?? to;
    return { from, to, length: from.distanceTo(to) };
  });
  let left = share * parts.reduce((sum, p) => sum + p.length, 0);
  for (const { from, to, length } of parts) {
    if (left <= length)
      return from.clone().lerp(to, length ? left / length : 0);
    left -= length;
  }
  return points.at(-1)?.clone();
}

/**
 * Paket der Simulation in der 3D-Ansicht (R-9), Verhalten wie `SimPacket` im
 * Plan: läuft beim Abspielen Teilstrecke für Teilstrecke, sonst steht es am Ziel.
 */
export function SpacePacket({
  routes,
  hop,
  onHop,
  onMove,
}: {
  routes: readonly CableRoute[];
  hop: number;
  onHop: (hop: number) => void;
  /** Meldet Element und Lage im Raum, die Ansicht setzt es auf den Bildschirm. */
  onMove: (el: HTMLElement | null, at?: THREE.Vector3) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { sim, steps } = useSim();
  const step = steps[sim.step];
  const running = sim.status === "running";
  const hops = (step?.nodes.length ?? 0) - 1;
  const [from, to] = [step?.nodes[hop], step?.nodes[hop + 1]];
  const shown = sim.status !== "cancelled" && !!from && !!to;

  useEffect(() => {
    onHop(running ? 0 : Math.max(hops - 1, -1));
    return () => {
      onHop(-1);
    };
  }, [sim.step, running, hops, onHop]);

  useEffect(() => {
    if (!shown) return;
    const route = routes.find(
      ({ edge }) =>
        step?.edges.includes(edge.id) &&
        edge.ends.some((end) => end.node === from) &&
        edge.ends.some((end) => end.node === to),
    );
    if (!route) return;
    const points =
      route.edge.ends[0].node === from
        ? route.points
        : [...route.points].reverse();
    const ms = (stepDelayMs(sim.tempo) * 0.75) / hops;
    const begun = performance.now();
    let frame = 0;
    const move = () => {
      const p = running ? Math.min((performance.now() - begun) / ms, 1) : 1;
      onMove(ref.current, pointAlong(points, (1 - Math.cos(p * Math.PI)) / 2));
      if (p < 1) frame = requestAnimationFrame(move);
      else if (running && hop < hops - 1) onHop(hop + 1);
    };
    move();
    return () => {
      cancelAnimationFrame(frame);
      onMove(null);
    };
  }, [
    shown,
    step,
    from,
    to,
    hop,
    hops,
    running,
    sim.tempo,
    routes,
    onHop,
    onMove,
  ]);

  if (!shown) return null;
  const failed = step?.problem?.kind === "ausgefallen";
  const Icon = failed ? PackageX : Package;
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`tiv-packet tiv-space__packet${failed ? " is-failed" : ""}`}
    >
      <Icon size={16} />
    </div>
  );
}

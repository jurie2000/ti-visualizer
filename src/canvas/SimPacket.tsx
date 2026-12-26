import { ViewportPortal, useReactFlow } from "@xyflow/react";
import { Package, PackageX } from "lucide-react";
import { useEffect, type CSSProperties } from "react";
import { travelTimes } from "../engine/simulation";
import { useSim, useTopology, useUi } from "../store";
import { boxOf } from "./ConnectionEdge";
import { pathLength, routePath } from "./route";
import type { ConnectionFlowEdge, DeviceFlowNode } from "./toFlow";

/**
 * Paket der Simulation (FR-9, D6): wandert je Schritt Verbindung für
 * Verbindung von Gerät zu Gerät. `hop` ist die Teilstrecke, auf der es gerade
 * ist (die Canvas hebt diese Kante hervor). Ohne Abspielen steht es am Ziel,
 * bei gestörtem Schritt am letzten erreichten Gerät (anderes Icon, nicht nur
 * Farbe). Bei reduzierter Bewegung zeigt die Canvas stattdessen die Textmarke
 * am Gerät (canvas.css).
 */
export function SimPacket({
  hop,
  onHop,
}: {
  hop: number;
  onHop: (hop: number) => void;
}) {
  const { getInternalNode, getEdge } = useReactFlow<
    DeviceFlowNode,
    ConnectionFlowEdge
  >();
  const { sim, steps, setTravel } = useSim();
  const route = useUi((s) => s.view.route);
  const edges = useTopology((s) => s.topology.edges);
  const step = steps[sim.step];
  const running = sim.status === "running";

  // Im Modus Einfach fehlen versteckte Geräte des Pfads
  const ids = (step?.nodes ?? []).filter((id) => getInternalNode(id));
  const boxes = ids.flatMap((id) => {
    const n = getInternalNode(id);
    return n ? [boxOf(n)] : [];
  });
  const hops = boxes.length - 1;

  useEffect(() => {
    onHop(running ? 0 : Math.max(hops - 1, -1));
    return () => {
      onHop(-1);
    };
  }, [sim.step, running, hops, onHop]);

  // Das Paket folgt dem Weg der Kante (Mockup: Schritt auf `edgePath`)
  // Mit Gelenkpunkten (L-12) läuft es durch diese, in Laufrichtung des Pakets
  const paths = boxes.slice(1).map((to, i) => {
    const from = boxes[i] ?? to;
    const e = edges.find(
      (x) =>
        step?.edges.includes(x.id) &&
        x.ends.some((end) => end.node === ids[i]) &&
        x.ends.some((end) => end.node === ids[i + 1]),
    );
    const way = e && getEdge(e.id)?.data;
    const wp = (way?.waypoints.length ? way.waypoints : way?.via) ?? [];
    const forward = e?.ends[0].node === ids[i];
    return routePath(
      from,
      to,
      route,
      // Die Schiene liegt am selben Gerät wie bei der gezeichneten Kante
      (way?.hub ?? "a") === (forward ? "a" : "b") ? "a" : "b",
      forward ? wp : [...wp].reverse(),
    ).d;
  });
  const times = travelTimes(paths.map(pathLength), sim.tempo);
  const travel =
    sim.status === "running"
      ? Math.round(times.reduce((sum, t) => sum + t, 0))
      : 0;
  useEffect(() => {
    setTravel(travel);
    return () => {
      setTravel(0);
    };
  }, [travel, setTravel]);

  const d = paths[hop];
  if (sim.status === "cancelled" || !step || !d) return null;
  const failed = step.problem?.kind === "ausgefallen";
  const Icon = failed ? PackageX : Package;

  return (
    <ViewportPortal>
      <div
        key={`${String(sim.step)}-${String(hop)}`}
        aria-hidden="true"
        className={`tiv-packet${running ? " is-moving" : ""}${failed ? " is-failed" : ""}`}
        onAnimationEnd={() => {
          if (hop < hops - 1) onHop(hop + 1);
        }}
        style={
          {
            offsetPath: `path("${d}")`,
            "--tiv-packet-ms": `${String(times[hop])}ms`,
          } as CSSProperties
        }
      >
        <Icon size={16} />
      </div>
    </ViewportPortal>
  );
}

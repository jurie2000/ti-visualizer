import {
  Cable,
  FlipHorizontal2,
  FlipVertical2,
  Trash2,
  Zap,
} from "lucide-react";
import { KIND_NAME } from "../engine/plan/zones";
import type { Zone } from "../schema";
import { simLocked, useSim, useTopology, useUi } from "../store";
import { Button } from "../ui/Button";

/**
 * Aktionsknöpfe unter dem Detail (Mockup `hasDetailActions`): Verbinden (M-9), Ausfall und Entfernen eines
 * Geräts, Trennen und Löschen einer Verbindung. Wie im Kontextmenü und bei Entf (Regelwerk 7):
 * Störungen sind auch während der Simulation möglich und brechen sie ab, Entfernen ist gesperrt.
 */
export function Actions({
  kind,
  id,
  fault,
  routed = false,
}: {
  kind: "node" | "edge";
  id: string;
  fault: boolean;
  /** Verbindung hat Gelenkpunkte (L-9). */
  routed?: boolean;
}) {
  const locked = simLocked(useSim((s) => s.sim));
  const { toggleFault, removeNode, removeEdge, setWaypoints } =
    useTopology.getState();
  const node = kind === "node";
  // In 3D lässt sich nichts verbinden (R-1)
  const space = useUi((s) => s.view.space);
  return (
    <div className="tiv-dactions">
      {node && !space && (
        <Button
          disabled={locked}
          onClick={() => {
            useUi.getState().setConnectPort({ node: id });
          }}
        >
          <Cable size={18} aria-hidden="true" />
          Verbinden
        </Button>
      )}
      <Button
        onClick={() => {
          toggleFault(id);
        }}
      >
        <Zap size={18} aria-hidden="true" />
        {node
          ? fault
            ? "Wieder in Betrieb nehmen"
            : "Ausfall simulieren"
          : fault
            ? "Verbindung wiederherstellen"
            : "Verbindung trennen"}
      </Button>
      {routed && (
        <Button
          onClick={() => {
            setWaypoints(id, []);
          }}
        >
          Gelenkpunkte zurücksetzen
        </Button>
      )}
      <Button
        className="tiv-dactions__remove"
        disabled={locked}
        onClick={() => {
          (node ? removeNode : removeEdge)(id);
          useUi.getState().select(undefined);
        }}
      >
        {node ? "Gerät entfernen" : "Verbindung löschen"}
      </Button>
    </div>
  );
}

const AXES = [
  ["x", "Waagerecht spiegeln", FlipHorizontal2],
  ["y", "Senkrecht spiegeln", FlipVertical2],
] as const;

/** Aktionen unter dem Detail einer Zone: Raum und Stockwerk lassen sich spiegeln (B-14) und samt Inhalt entfernen (B-12). */
export function ZoneActions({ zone }: { zone: Zone }) {
  const locked = simLocked(useSim((s) => s.sim));
  const remove = (withContents: boolean) => {
    useTopology.getState().removeZone(zone.id, withContents);
    useUi.getState().select(undefined);
  };
  // Beim Stockwerk bleibt der Flur unten, deshalb nur waagerecht (B-14), ein Gebäude spiegelt nicht
  const axes = AXES.slice(
    0,
    zone.kind === "raum" ? 2 : zone.kind === "stockwerk" ? 1 : 0,
  );
  return (
    <div className="tiv-dactions">
      {axes.map(([axis, name, Icon]) => (
        <Button
          key={axis}
          disabled={locked}
          onClick={() => {
            useTopology.getState().mirrorZone(zone.id, axis);
          }}
        >
          <Icon size={18} aria-hidden="true" />
          {name}
        </Button>
      ))}
      <Button
        className="tiv-dactions__remove"
        disabled={locked}
        onClick={() => {
          remove(false);
        }}
      >
        <Trash2 size={18} aria-hidden="true" />
        {zone.kind ? KIND_NAME[zone.kind] : "Zone"} entfernen
      </Button>
      {zone.kind && (
        <Button
          className="tiv-dactions__remove"
          disabled={locked}
          onClick={() => {
            remove(true);
          }}
        >
          <Trash2 size={18} aria-hidden="true" />
          Samt Inhalt entfernen
        </Button>
      )}
    </div>
  );
}

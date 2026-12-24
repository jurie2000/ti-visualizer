import { KIND_NAME } from "../canvas/toFlow";
import type { Zone } from "../schema";
import { simLocked, useSim, useTopology, useUi } from "../store";
import { Button } from "../ui/Button";

/**
 * Aktionsknöpfe unter dem Detail (Mockup `hasDetailActions`): Ausfall und Entfernen eines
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
  return (
    <div className="tiv-dactions">
      <Button
        onClick={() => {
          toggleFault(id);
        }}
      >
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

/** Aktionen unter dem Detail einer Zone (B-12): Raum und Stockwerk lassen sich auch samt Inhalt entfernen. */
export function ZoneActions({ zone }: { zone: Zone }) {
  const locked = simLocked(useSim((s) => s.sim));
  const remove = (withContents: boolean) => {
    useTopology.getState().removeZone(zone.id, withContents);
    useUi.getState().select(undefined);
  };
  return (
    <div className="tiv-dactions">
      <Button
        disabled={locked}
        onClick={() => {
          remove(false);
        }}
      >
        {zone.kind ? KIND_NAME[zone.kind] : "Zone"} entfernen
      </Button>
      {zone.kind && (
        <Button
          disabled={locked}
          onClick={() => {
            remove(true);
          }}
        >
          Samt Inhalt entfernen
        </Button>
      )}
    </div>
  );
}

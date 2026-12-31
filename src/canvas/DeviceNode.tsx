import {
  Handle,
  Position,
  useConnection,
  useConnectionStore,
  type NodeProps,
} from "@xyflow/react";
import { AlertTriangle, CircleCheck } from "lucide-react";
import type { CSSProperties } from "react";
import { FALLBACK_ICON, ICONS, categoryColor } from "../ui/deviceStyle";
import { CardMark } from "../ui/CardChip";
import type { DeviceFlowNode } from "./toFlow";

/**
 * Gerät auf der Canvas (#561): Form und Farbfeld mit Symbol je Kategorie (nie nur
 * Farbe), Kurzname, Arbeitsplatz, darunter die gesteckten Karten.
 *
 * Handles (T-204): Die Kanten laufen schwebend (siehe `ConnectionEdge`), die
 * Handles legen nur fest, wo man verbindet. Quelle: sichtbarer Punkt am rechten
 * Rand. Ziel: die ganze Kachel, aber nur während ein Zug läuft, damit das
 * Verschieben des Geräts unberührt bleibt.
 */
export function DeviceNode({
  data,
  selected,
  isConnectable,
}: NodeProps<DeviceFlowNode>) {
  const { node, device, category, title, sub } = data;
  const Icon = ICONS[device.icon] ?? FALLBACK_ICON;
  // Ziel annehmen beim Ziehen und beim Verbinden per Klick (Punkt, dann Ziel)
  const dragging = useConnection().inProgress;
  const clicked = useConnectionStore(
    (s) => s.connectionClickStartHandle !== null,
  );
  const connecting = dragging || clicked;
  return (
    <div
      className={`tiv-node tiv-shape-${category?.shape ?? "box"}${selected ? " is-selected" : ""}${node.fault ? " is-fault" : ""}`}
      style={{ "--cat": categoryColor(device.category) } as CSSProperties}
    >
      <div className="tiv-node__shape">
        <div className="tiv-node__body">
          <span className="tiv-node__icon" aria-hidden="true">
            <Icon size={18} />
          </span>
          <div className="tiv-node__text">
            <span className="tiv-node__name">{title}</span>
            {sub && <span className="tiv-node__sub">{sub}</span>}
            {!!node.cards?.length && (
              <div className="tiv-node__slot">
                {node.cards.map((c) => (
                  <CardMark key={c.kind} nodeId={node.id} card={c} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      {(selected || node.fault) && (
        <span className="tiv-node__state" aria-hidden="true">
          {selected && <CircleCheck size={14} />}
          {node.fault && (
            <AlertTriangle size={14} className="tiv-node__fault" />
          )}
        </span>
      )}
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={isConnectable}
        isConnectableStart={false}
        className={`tiv-handle tiv-handle--target${connecting ? " is-active" : ""}`}
      />
      <Handle
        type="source"
        position={Position.Right}
        // Gesperrte Fläche (Simulation, 3D-Ansicht): kein Verbinden per Ziehen
        isConnectable={isConnectable}
        isConnectableStart={isConnectable}
        className="tiv-handle tiv-handle--source"
      />
    </div>
  );
}

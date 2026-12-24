import {
  Handle,
  Position,
  useConnection,
  useConnectionStore,
  type NodeProps,
} from "@xyflow/react";
import { AlertTriangle, CircleCheck } from "lucide-react";
import type { CSSProperties } from "react";
import { FALLBACK_ICON, ICONS, categoryColor } from "./deviceStyle";
import { isFree } from "../engine/rules";
import { isoActive, useSettings, useTopology, useUi } from "../store";
import { CardMark } from "./CardChip";
import type { DeviceFlowNode } from "./toFlow";

/**
 * Gerät auf der Canvas: Kategorie-Leiste (Farbe) und Form (nie nur Farbe),
 * Icon, Kurzname, Name. In der isometrischen Ansicht (I-7) wird daraus ein Quader.
 *
 * Erweiterungspunkte:
 * - Handles (T-204): Die Kanten laufen schwebend (siehe `ConnectionEdge`), die
 *   Handles legen nur fest, wo man verbindet. Quelle: sichtbarer Punkt am
 *   rechten Rand. Ziel: die ganze Kachel, aber nur während ein Zug läuft,
 *   damit das Verschieben des Geräts unberührt bleibt.
 * - Kartenmarken (T-205, T-718): `.tiv-node__slot` unter dem Namen, `data.node.cards`.
 */
export function DeviceNode({
  data,
  selected,
  isConnectable,
}: NodeProps<DeviceFlowNode>) {
  const { node, device, category } = data;
  const shape = category?.shape ?? "box";
  // Ziel annehmen beim Ziehen und beim Verbinden per Klick (Punkt, dann Ziel)
  const dragging = useConnection().inProgress;
  const clicked = useConnectionStore(
    (s) => s.connectionClickStartHandle !== null,
  );
  const connecting = dragging || clicked;
  const iso = useUi(isoActive);
  return (
    <div
      className={`tiv-node tiv-shape-${shape}${selected ? " is-selected" : ""}${node.fault ? " is-fault" : ""}`}
      style={{ "--cat": categoryColor(device.category) } as CSSProperties}
    >
      {iso ? (
        <span className="tiv-node__cube" aria-hidden="true">
          <span className="tiv-node__top">
            <DeviceIcon id={device.icon} size={24} />
          </span>
        </span>
      ) : (
        <NodeBody data={data} selected={selected} />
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
        // Gesperrte Fläche (Simulation, isometrische Ansicht): kein Verbinden per Ziehen
        isConnectable={isConnectable}
        isConnectableStart={isConnectable}
        className="tiv-handle tiv-handle--source"
      />
    </div>
  );
}

/** Beschriftung eines Geräts. In der isometrischen Ansicht zeichnet sie `IsoLabel` als eigene Ebene. */
function NodeBody({
  data,
  selected,
  brief,
}: {
  data: DeviceFlowNode["data"];
  selected?: boolean;
  /** Nur der Kurzname (B-13). */
  brief?: boolean | undefined;
}) {
  const { node, device } = data;
  const advanced = useSettings((s) => s.mode === "advanced");
  const topology = useTopology((s) => s.topology);
  return (
    <div className="tiv-node__body">
      <span className="tiv-node__bar" aria-hidden="true" />
      <div className="tiv-node__text">
        <span className="tiv-node__abbr">
          <DeviceIcon id={device.icon} />
          {device.abbr}
          {selected && (
            <CircleCheck
              size={14}
              aria-hidden="true"
              className="tiv-node__selected"
            />
          )}
          {node.fault && (
            <AlertTriangle
              size={14}
              aria-hidden="true"
              className="tiv-node__fault"
            />
          )}
        </span>
        {!brief && (
          <>
            <span className="tiv-node__name">{node.label ?? device.name}</span>
            {advanced && (
              <ul className="tiv-ports-row" aria-label="Anschlüsse">
                {device.ports.map((p) => {
                  const free = isFree(topology, node.id, p);
                  return (
                    <li
                      key={p.id}
                      className={free ? "is-free" : "is-used"}
                      aria-label={`${p.name}: ${free ? "frei" : "belegt"}`}
                    >
                      <span aria-hidden="true">{free ? "○" : "●"}</span>
                      <span aria-hidden="true">{p.name}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="tiv-node__slot">
              {node.cards?.map((c) => (
                <CardMark key={c.kind} nodeId={node.id} card={c} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Beschriftung in der isometrischen Ansicht (I-8): ein eigener Knoten über allen
 * Quadern, damit der Quader eines näheren Geräts sie nie verdeckt.
 */
export function IsoLabel({ data, selected }: NodeProps<DeviceFlowNode>) {
  const brief = data.brief && !selected;
  return (
    <div
      className={`tiv-isolabel${brief ? " is-brief" : ""}`}
      style={{ "--cat": categoryColor(data.device.category) } as CSSProperties}
    >
      <NodeBody data={data} selected={selected} brief={brief} />
    </div>
  );
}

function DeviceIcon({ id, size = 16 }: { id: string; size?: number }) {
  const Icon = ICONS[id] ?? FALLBACK_ICON;
  return <Icon size={size} aria-hidden="true" />;
}

import { Plus } from "lucide-react";
import { useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  DRAG_TYPE,
  FALLBACK_ICON,
  ICONS,
  categoryColor,
} from "../canvas/deviceStyle";
import type { Catalog } from "../schema";
import { useTouchDrag } from "./useTouchDrag";

export type DeviceType = Catalog["deviceTypes"][number];

interface Props {
  device: DeviceType;
  onAdd: (type: string, at?: { x: number; y: number }) => void;
}

/** Ein Gerätetyp: Knopf zum Hinzufügen (Klick, Enter, Leertaste oder Ziehen). */
export function PaletteItem({ device, onAdd }: Props) {
  const Icon = ICONS[device.icon] ?? FALLBACK_ICON;
  const ref = useRef<HTMLButtonElement>(null);
  const at = useTouchDrag(ref, (p) => {
    onAdd(device.id, p);
  });
  const content = (
    <>
      <span className="tiv-tile">
        <Icon size={17} aria-hidden="true" />
      </span>
      <span className="tiv-palette__text">
        <strong>{device.abbr}</strong>
        {device.name !== device.abbr && <span>{device.name}</span>}
      </span>
    </>
  );
  return (
    <li
      className="tiv-palette__item"
      style={{ "--cat": categoryColor(device.category) } as CSSProperties}
    >
      <button
        ref={ref}
        type="button"
        className="tiv-palette__add"
        draggable
        aria-label={`${device.abbr} ${device.name} hinzufügen`}
        onClick={() => {
          onAdd(device.id);
        }}
        onDragStart={(e) => {
          e.dataTransfer.setData(DRAG_TYPE, device.id);
          e.dataTransfer.effectAllowed = "copy";
        }}
      >
        {content}
        <Plus size={17} aria-hidden="true" className="tiv-palette__plus" />
      </button>
      {at &&
        createPortal(
          <div
            className="tiv-palette__ghost"
            aria-hidden="true"
            style={
              {
                "--cat": categoryColor(device.category),
                left: at.x,
                top: at.y,
              } as CSSProperties
            }
          >
            {content}
          </div>,
          document.body,
        )}
    </li>
  );
}

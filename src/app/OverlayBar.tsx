import { LayoutGrid, Play } from "lucide-react";
import { flushSync } from "react-dom";
import type { RailItem } from "../panels/SidePanel";
import { Button } from "../ui/Button";
import { DETAIL_MENUS, type Overlay } from "./useOverlay";

export function OverlayBar({
  space,
  rail,
  overlay,
  setOverlay,
}: {
  space: boolean;
  rail: RailItem[];
  overlay: Overlay;
  setOverlay: (overlay: Overlay) => void;
}) {
  const items: RailItem[] = [
    {
      label: space ? "Aktionen" : "Palette",
      icon: space ? Play : LayoutGrid,
    },
    ...rail,
  ];
  return (
    <div className="tiv-overlaybar">
      {items.map((r, i) => {
        const key =
          i === 0 ? "palette" : DETAIL_MENUS.find((m) => m === r.label);
        return (
          <Button
            key={r.label}
            aria-expanded={key && overlay === key}
            onClick={() => {
              if (!key) {
                setOverlay(null);
                r.onClick?.();
                return;
              }
              // Erst sichtbar nimmt die Überlagerung den Fokus an
              flushSync(() => {
                setOverlay(overlay === key ? null : key);
              });
              document
                .querySelector<HTMLElement>('.tiv-main aside[data-open="true"]')
                ?.focus();
            }}
          >
            <r.icon size={20} aria-hidden="true" />
            <span>{r.label}</span>
          </Button>
        );
      })}
    </div>
  );
}

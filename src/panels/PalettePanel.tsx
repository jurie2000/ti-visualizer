import { useReactFlow } from "@xyflow/react";
import { LayoutGrid } from "lucide-react";
import {
  FALLBACK_ICON,
  ICONS,
  NODE_SIZE,
  categoryColor,
} from "../canvas/deviceStyle";
import { simLocked, useCatalog, useSim, useTopology } from "../store";
import type { RailItem } from "../app/SidePanel";
import { useToast } from "../ui/Toast";
import { ALL, Palette } from "./Palette";

/**
 * Palette in der App-Shell: Enter/Klick setzt das Gerät in die Mitte des
 * sichtbaren Canvas-Bereichs (leicht versetzt, damit Geräte nicht exakt
 * übereinander landen), Ziehen mit dem Finger an die Stelle `at` (M-14). Läuft innerhalb des `ReactFlowProvider`.
 * Einfach lässt Typen mit `onlyAdvanced` weg (Regelwerk 11).
 */
export function PalettePanel({
  menu,
  onAdded,
  onDropped,
}: {
  menu: string;
  onAdded?: () => void;
  onDropped?: () => void;
}) {
  const { screenToFlowPosition } = useReactFlow();
  const addNode = useTopology((s) => s.addNode);
  const toast = useToast();

  const add = (type: string, at?: { x: number; y: number }) => {
    if (simLocked(useSim.getState().sim)) {
      toast.show("Während der Simulation ist die Topologie gesperrt.");
      return;
    }
    const canvas = document.querySelector(".react-flow");
    const rect = canvas?.getBoundingClientRect();
    const center = screenToFlowPosition(
      at ?? {
        x: (rect?.left ?? 0) + (rect?.width ?? 0) / 2,
        y: (rect?.top ?? 0) + (rect?.height ?? 0) / 2,
      },
    );
    const shift = at
      ? 0
      : (useTopology.getState().topology.nodes.length % 6) * 24;
    const result = addNode(type, {
      x: Math.round(center.x - NODE_SIZE.width / 2 + shift),
      y: Math.round(center.y - NODE_SIZE.height / 2 + shift),
    });
    if (!result.ok) toast.show(result.reason);
    else {
      onAdded?.(); // Überlagerung schließen, damit das neue Gerät sichtbar ist (T-703)
      if (at) onDropped?.();
    }
  };

  return <Palette onAdd={add} menu={menu} />;
}

/** Symbole der Palette (T-711): „Alle“, dann je Kategorie mit passenden Geräten das Symbol ihres ersten Geräts. */
export function usePaletteRail(): [RailItem, ...RailItem[]] {
  const catalog = useCatalog((s) => s.catalog);
  const categories = [...catalog.categories]
    .sort((a, b) => a.order - b.order)
    .flatMap((c) => {
      const first = catalog.deviceTypes.find(
        (d) => d.placeable && d.category === c.id,
      );
      return first
        ? [
            {
              label: c.name,
              icon: ICONS[first.icon] ?? FALLBACK_ICON,
              color: categoryColor(c.id),
            },
          ]
        : [];
    });
  return [{ label: ALL, icon: LayoutGrid }, ...categories];
}

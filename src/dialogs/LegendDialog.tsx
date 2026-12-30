import { useCatalog } from "../store";
import { Dialog } from "../ui/Dialog";
import "./window.css";

type Props = { open: boolean; onClose: () => void };

/** „Legende“ im Menü „Hilfe“ (M-13): die Verbindungsarten. */
export function LegendDialog({ open, onClose }: Props) {
  const kinds = useCatalog((s) => s.catalog.protocols.connectionKinds);
  return (
    <Dialog open={open} title="Legende" onClose={onClose}>
      <section className="tiv-info">
        <h3>Verbindungsarten</h3>
        <ul className="tiv-legend tiv-group">
          {kinds.map((k) => (
            <li key={k.id}>
              <svg width="52" height="12" aria-hidden="true">
                <path
                  d="M2 6h48"
                  fill="none"
                  strokeLinecap="round"
                  style={{
                    stroke: `var(--tiv-edge-${k.id})`,
                    strokeWidth: `var(--tiv-edge-${k.id}-width)`,
                    strokeDasharray: `var(--tiv-edge-${k.id}-dash, none)`,
                  }}
                />
              </svg>
              <span>
                <strong>{k.name}</strong> {k.meaning}, {k.lineStyle}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </Dialog>
  );
}

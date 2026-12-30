import { ChevronDown, ChevronRight } from "lucide-react";
import { useId, type ReactNode } from "react";

interface Props {
  title: string;
  count: number;
  open: boolean;
  /** Ohne ist die Gruppe das ganze Menü, dessen Titel sie schon nennt. */
  onToggle?: (() => void) | undefined;
  children: ReactNode;
}

/** Einklappbare Gruppe der Palette. */
export function PaletteGroup({
  title,
  count,
  open,
  onToggle,
  children,
}: Props) {
  const id = useId();
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <section className="tiv-palette__group" aria-label={title}>
      {onToggle && (
        <h3>
          <button
            type="button"
            className="tiv-palette__head"
            aria-expanded={open}
            aria-controls={id}
            onClick={onToggle}
          >
            {title}
            <span className="tiv-palette__count">{count}</span>
            <Chevron size={14} aria-hidden="true" />
          </button>
        </h3>
      )}
      <ul id={id} hidden={!open} className="tiv-palette__list tiv-group">
        {children}
      </ul>
    </section>
  );
}

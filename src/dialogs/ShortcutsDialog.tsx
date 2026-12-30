import { useEffect } from "react";
import { label, OWN_KEYS, REDO } from "../app/keys";
import { Dialog } from "../ui/Dialog";
import "./shortcuts.css";

const GROUPS: { title: string; rows: [string, string][] }[] = [
  {
    title: "Allgemein",
    rows: [
      [label("S"), "Als Datei speichern (Teilen)"],
      ["?", "Diese Übersicht öffnen"],
      ["Esc", "Dialog, Menü oder Verbinden abbrechen"],
    ],
  },
  {
    title: "Bearbeiten",
    rows: [
      [label("Z"), "Einen Schritt zurück"],
      [REDO, "Einen Schritt vor"],
      [label("C"), "Gerät kopieren"],
      [label("V"), "Kopie einfügen"],
      ["Entf oder Rücktaste", "Gerät, Verbindung oder Zone löschen"],
    ],
  },
  {
    title: "Canvas",
    rows: [
      ["Tab", "Zum nächsten Gerät oder zur nächsten Verbindung"],
      ["Enter, dann Pfeiltasten", "Gerät wählen und verschieben"],
      ["V", "Verbinden: Quelle wählen, mit Tab zum Ziel, erneut V"],
      ["Menütaste oder Umschalt+F10", "Menü des gewählten Elements"],
    ],
  },
  {
    title: "Simulation",
    rows: [
      ["Leertaste", "Wiedergabe oder Pause"],
      ["Pfeil rechts, Pfeil links", "Schritt vor, Schritt zurück"],
      ["Esc", "Simulation abbrechen"],
    ],
  },
];

/** Übersicht aller Tastaturkürzel (FR-22), im Menü „Hilfe“ oder mit „?“. */
export function ShortcutsDialog({
  open,
  onChange,
}: {
  open: boolean;
  onChange: (open: boolean) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : undefined;
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.defaultPrevented || target?.closest(OWN_KEYS)) return;
      e.preventDefault();
      onChange(true);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [onChange]);

  return (
    <Dialog
      open={open}
      title="Tastaturkürzel"
      onClose={() => {
        onChange(false);
      }}
    >
      {GROUPS.map((g) => (
        <section key={g.title}>
          <h3>{g.title}</h3>
          <dl className="tiv-keys">
            {g.rows.map(([keys, what]) => (
              <div key={keys}>
                <dt>
                  <kbd>{keys}</kbd>
                </dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </Dialog>
  );
}

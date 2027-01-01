import { Fragment, useEffect } from "react";
import { label, OVERVIEW_KEY, OWN_KEYS, REDO } from "../ui/keys";
import { Dialog } from "../ui/Dialog";

/** Je Zeile: Tasten, Wirkung und das Wort zwischen den Tasten. */
const GROUPS: { title: string; rows: [string[], string, string?][] }[] = [
  {
    title: "Allgemein",
    rows: [
      [[label("S")], "Als Datei speichern (Teilen)"],
      [["?"], "Diese Übersicht öffnen"],
      [[OVERVIEW_KEY], "Hinweise zur Oberfläche (auf der Fläche)"],
      [["Esc"], "Dialog, Menü oder Verbinden abbrechen"],
    ],
  },
  {
    title: "Bearbeiten",
    rows: [
      [[label("Z")], "Einen Schritt zurück"],
      [[REDO], "Einen Schritt vor"],
      [[label("C")], "Gerät kopieren"],
      [[label("V")], "Kopie einfügen"],
      [["Entf", "Rücktaste"], "Gerät, Verbindung oder Zone löschen", "oder"],
    ],
  },
  {
    title: "Canvas",
    rows: [
      [["Tab"], "Zum nächsten Gerät oder zur nächsten Verbindung"],
      [["Enter", "Pfeiltasten"], "Gerät wählen und verschieben", "dann"],
      [["V"], "Verbinden: Quelle wählen, mit Tab zum Ziel, erneut V"],
      [["Menütaste", "Umschalt+F10"], "Menü des gewählten Elements", "oder"],
    ],
  },
  {
    title: "Simulation",
    rows: [
      [["Leertaste"], "Wiedergabe oder Pause"],
      [["Pfeil rechts", "Pfeil links"], "Schritt vor, Schritt zurück"],
      [["Esc"], "Simulation abbrechen"],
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
      <div className="tiv-info tiv-info--keys">
        {GROUPS.map((g) => (
          <section key={g.title}>
            <h3>{g.title}</h3>
            <dl className="tiv-keys tiv-group">
              {g.rows.map(([keys, what, between = ""]) => (
                <div key={what}>
                  <dt>
                    {keys.map((key, i) => (
                      <Fragment key={key}>
                        {i > 0 && ` ${between} `}
                        <kbd>{key}</kbd>
                      </Fragment>
                    ))}
                  </dt>
                  <dd>{what}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Dialog>
  );
}

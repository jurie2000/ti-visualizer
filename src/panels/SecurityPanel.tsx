import {
  ChevronDown,
  CircleAlert,
  Crosshair,
  Info,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { isNarrow } from "../app/narrow";
import { useShowNodes } from "../canvas/fit";
import { runChecks, type Finding, type Severity } from "../engine/checks";
import { deviceName } from "../engine/names";
import { refsOf } from "../schema";
import { useCatalog, useOpen, useTopology, useUi } from "../store";
import { Button } from "../ui/Button";
import { SourceRefs } from "../ui/SourceRefs";
import "./security.css";

// Icon und Wort, nie nur Farbe (D10)
const ICON: Record<Severity, typeof Info> = {
  Fehler: CircleAlert,
  Warnung: TriangleAlert,
  Hinweis: Info,
};
const PLURAL: Record<Severity, string> = {
  Fehler: "Fehler",
  Warnung: "Warnungen",
  Hinweis: "Hinweise",
};
const SEVERITIES: Severity[] = ["Fehler", "Warnung", "Hinweis"];

/**
 * Menü „Sicherheit prüfen“ (FR-19, M-18): Befunde nach Schwere, der Plan bleibt
 * bedienbar. Ein aufgeklappter Befund hebt seine Geräte im Plan hervor.
 */
export function SecurityPanel({ onShow }: { onShow: () => void }) {
  const topology = useTopology((s) => s.topology);
  const catalog = useCatalog((s) => s.catalog);
  const imported = useOpen((s) => s.imported);
  const space = useUi((s) => s.view.space);
  const show = useShowNodes();
  const [open, setOpen] = useState<string>();
  const findings = useMemo(
    () => runChecks(topology, catalog),
    [topology, catalog],
  );

  /** Betroffene Geräte, bei einer Verbindung ihre beiden Enden. */
  const affected = (f: Finding) =>
    f.nodes.length > 0
      ? f.nodes
      : topology.edges
          .filter((e) => f.edges.includes(e.id))
          .flatMap((e) => e.ends.map((x) => x.node));

  const current = findings.find((f) => f.key === open);
  // Als Text, damit eine Änderung am Plan die Hervorhebung nur bei anderen Geräten neu setzt
  const marked = current ? affected(current).join("\n") : "";
  useEffect(() => {
    useUi.getState().mark(marked ? marked.split("\n") : []);
  }, [marked]);
  useEffect(
    () => () => {
      // Auf schmalen Fenstern gibt die Karte den Plan erst frei, wenn sie schließt
      if (!isNarrow()) useUi.getState().mark([]);
    },
    [],
  );

  return (
    <div className="tiv-sheet tiv-sec">
      <h3 className="tiv-card__title">Sicherheit prüfen</h3>
      <div className="tiv-card__body">
        {findings.length === 0 ? (
          <div className="tiv-group tiv-sec__none">
            <ShieldCheck size={26} aria-hidden="true" />
            <p>
              <strong>Keine Befunde</strong>
              Der Aufbau hält alle geprüften Regeln ein.
            </p>
          </div>
        ) : (
          <ul className="tiv-sec__counts" aria-label="Anzahl der Befunde">
            {SEVERITIES.map((s) => {
              const n = findings.filter((f) => f.severity === s).length;
              const Icon = ICON[s];
              return (
                n > 0 && (
                  <li key={s} data-severity={s}>
                    <Icon size={15} aria-hidden="true" />
                    {n} {n === 1 ? s : PLURAL[s]}
                  </li>
                )
              );
            })}
          </ul>
        )}
        {findings.length > 0 && (
          <ul className="tiv-group tiv-sec__list" aria-label="Befunde">
            {findings.map((f) => {
              const Icon = ICON[f.severity];
              const rule = catalog.checks.find((c) => c.id === f.id);
              const nodes = affected(f);
              const names = nodes.map((n) => deviceName(topology, catalog, n));
              const expanded = f.key === open;
              return (
                <li key={f.key} data-severity={f.severity}>
                  <button
                    type="button"
                    className="tiv-sec__row"
                    aria-expanded={expanded}
                    onClick={() => {
                      setOpen(expanded ? undefined : f.key);
                    }}
                  >
                    <span className="tiv-sec__icon">
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <span>
                      <strong>{f.name}</strong>{" "}
                      <small>
                        {[
                          f.severity,
                          names.length > 2
                            ? `${String(names.length)} Geräte`
                            : names.join(", "),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </span>
                    <ChevronDown size={16} aria-hidden="true" />
                  </button>
                  {expanded && (
                    <div className="tiv-sec__more">
                      <p>{f.explanation}</p>
                      {names.length > 2 && <p>Betrifft: {names.join(", ")}</p>}
                      {rule && (
                        <SourceRefs
                          refs={refsOf(rule)}
                          sources={catalog.sources}
                        />
                      )}
                      {nodes[0] && (
                        <Button
                          onClick={() => {
                            // In 3D fährt die Kamera nur zu einer Auswahl
                            if (space)
                              useUi
                                .getState()
                                .select({ kind: "node", id: nodes[0] ?? "" });
                            else show(nodes);
                            onShow();
                          }}
                        >
                          <Crosshair size={15} aria-hidden="true" />
                          Im Plan zeigen
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {imported && (
          <section aria-label="Importbefunde">
            <h4>Importbefunde aus {imported.fileName}</h4>
            <ul className="tiv-group tiv-sec__imported">
              {imported.list.map((f, i) => {
                const Icon = ICON[f.severity];
                return (
                  <li key={i}>
                    <Icon size={18} aria-hidden="true" />
                    <span>
                      {f.severity}: {f.message}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

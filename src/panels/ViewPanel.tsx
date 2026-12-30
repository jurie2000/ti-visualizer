import { useReactFlow } from "@xyflow/react";
import {
  Building2,
  Check,
  Layers,
  Spline,
  type LucideIcon,
} from "lucide-react";
import { ACCESS_SIZE, NODE_SIZE } from "../canvas/deviceStyle";
import { measuredSizes, useEditLocked, useFit } from "../canvas/fit";
import { alignFloors, rowOfBuildings, straightenEdges } from "../engine/align";
import { tileSize } from "../engine/layout";
import type { Environment, Topology } from "../schema";
import {
  simLocked,
  useCatalog,
  useSettings,
  useSim,
  useTopology,
  useUi,
  type ViewSettings,
} from "../store";
import { useToast } from "../ui/Toast";

import land from "../assets/umgebung/land.webp";
import none from "../assets/umgebung/ohne.webp";
import mountains from "../assets/umgebung/berge.webp";
import city from "../assets/umgebung/stadt.webp";
import town from "../assets/umgebung/ort.webp";

type Switch = "edges" | "zones" | "handles" | "minimap";

const TOGGLES: [Switch, string][] = [
  ["edges", "Verbindungen"],
  ["zones", "Zonen"],
  ["handles", "Anschlusspunkte"],
];

const DIMENSIONS: [boolean, string][] = [
  [false, "Plan"],
  [true, "3D"],
];
const ROUTES: [ViewSettings["route"], string][] = [
  ["curve", "Kurven"],
  ["ortho", "Gebündelt"],
];
const LABELS: [ViewSettings["labels"], string][] = [
  ["all", "Alle"],
  ["key", "Wichtige"],
  ["none", "Keine"],
];

const PLACES: [Environment, string, string][] = [
  ["ohne", "Ohne", none],
  ["land", "Ländlich", land],
  ["ort", "Ort", town],
  ["stadt", "Stadt", city],
  ["berge", "Berge", mountains],
];

/** Umschalter mit einer gewählten Stufe (Mockup `routeModes`, `labelModes`). */
function Segmented<K extends "space" | "route" | "labels">({
  name,
  field,
  options,
}: {
  name: string;
  field: K;
  options: [ViewSettings[K], string][];
}) {
  const value = useUi((s) => s.view[field]);
  return (
    <div className="tiv-row">
      <span aria-hidden="true">{name}</span>
      <div role="group" aria-label={name} className="tiv-segmented">
        {options.map(([id, label]) => (
          <button
            key={label}
            type="button"
            aria-pressed={value === id}
            onClick={() => {
              useUi.getState().setView({ [field]: id });
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Umgebung der 3D-Ansicht (R-18), gespeichert mit dem Projekt. */
function Surroundings() {
  const chosen = useTopology((s) => s.topology.environment) ?? "ort";
  const locked = useSim((s) => simLocked(s.sim));
  return (
    <section aria-labelledby="umgebung">
      <h4 id="umgebung">Umgebung</h4>
      <div role="group" aria-labelledby="umgebung" className="tiv-places">
        {PLACES.map(([id, name, picture]) => (
          <button
            key={id}
            type="button"
            aria-pressed={chosen === id}
            disabled={locked}
            onClick={() => {
              useTopology.getState().setEnvironment(id);
            }}
          >
            <img
              src={picture}
              alt=""
              draggable={false}
              width={160}
              height={100}
            />
            <span>
              {chosen === id && <Check size={14} aria-hidden="true" />}
              {name}
            </span>
          </button>
        ))}
      </div>
      <p>
        {chosen === "ohne"
          ? "Nur eigene Häuser, ohne Menschen und Autos."
          : "Mit Menschen und Autos. Wird mit dem Projekt gespeichert."}
      </p>
    </section>
  );
}

/** Knöpfe, die den Plan ausrichten (M-4, M-5 bis M-7), je Klick ein Rückgängig-Schritt. */
function Arrange() {
  const { getNodes } = useReactFlow();
  const catalog = useCatalog((s) => s.catalog);
  const locked = useEditLocked();
  const toast = useToast();
  const fit = useFit();
  const button = (
    Icon: LucideIcon,
    name: string,
    hint: string,
    idle: string,
    align: (t: Topology) => Topology,
  ) => (
    <button
      type="button"
      disabled={locked}
      onClick={() => {
        const { topology, replace } = useTopology.getState();
        replace(align(topology));
        if (useTopology.getState().topology === topology) toast.show(idle);
        // Erst nach dem Neuzeichnen, sonst gilt die alte Lage
        else setTimeout(fit, 30);
      }}
    >
      <Icon size={18} aria-hidden="true" />
      <span>
        {name}
        <small>{hint}</small>
      </span>
    </button>
  );
  return (
    <section aria-label="Anordnen" className="tiv-arrange">
      <h4>
        Anordnen <small>ändert den Plan</small>
      </h4>
      <div className="tiv-group">
        {button(
          Layers,
          "Stockwerke bündig",
          "Gleiche Kante und Breite je Haus",
          "Es gibt keine Stockwerke mit verschiedenen Kanten.",
          alignFloors,
        )}
        {button(
          Spline,
          "Leitungen begradigen",
          "Nur Linien mit eigenen Gelenkpunkten",
          "Keine Linie mit eigenen Gelenkpunkten läuft schräg.",
          (t) => {
            const sizes = measuredSizes(getNodes());
            return straightenEdges(
              t,
              (n) => sizes.get(n.id) ?? tileSize(n, catalog, NODE_SIZE),
            );
          },
        )}
        {button(
          Building2,
          "Gebäude in Reihe",
          "Erdgeschosse auf einer Linie, gleicher Abstand",
          "Es gibt keine Gebäude, die versetzt stehen.",
          (t) => rowOfBuildings(t, NODE_SIZE, ACCESS_SIZE),
        )}
      </div>
    </section>
  );
}

/** Menü „Ansicht“ (M-3): Schalter blenden ein und aus, Umschalter ändern die Linien, Knöpfe den Plan. */
export function ViewPanel() {
  const view = useUi((s) => s.view);
  const advanced = useSettings((s) => s.mode) === "advanced";
  const toggles: typeof TOGGLES = [
    ...TOGGLES,
    // Die Szene hat keine Minimap (R-1)
    ...(view.space ? [] : ([["minimap", "Minimap"]] as typeof TOGGLES)),
  ];
  return (
    <div className="tiv-sheet">
      <h3 className="tiv-card__title">Ansicht</h3>
      <div className="tiv-card__body">
        {advanced && (
          <div className="tiv-group">
            <Segmented name="Darstellung" field="space" options={DIMENSIONS} />
          </div>
        )}
        <section aria-label="Einblenden">
          <h4>Einblenden</h4>
          <div className="tiv-group">
            {toggles.map(([key, label]) => (
              <button
                data-switch={key}
                key={key}
                type="button"
                className="tiv-switch"
                aria-pressed={view[key]}
                onClick={() => {
                  useUi.getState().setView({ [key]: !view[key] });
                }}
              >
                <span>{label}</span>
                <span className="tiv-switch__track" aria-hidden="true">
                  <span className="tiv-switch__knob" />
                </span>
              </button>
            ))}
          </div>
        </section>
        {view.space && <Surroundings />}
        <section aria-label="Linien">
          <h4>Linien</h4>
          <div className="tiv-group">
            <Segmented name="Führung" field="route" options={ROUTES} />
            <Segmented name="Beschriftung" field="labels" options={LABELS} />
          </div>
          <p>„Wichtige“ blendet Ethernet und WLAN aus.</p>
        </section>
        {advanced && !view.space && <Arrange />}
      </div>
    </div>
  );
}

/** Menü „Legende“ (M-2): die Verbindungsarten. */
export function LegendPanel() {
  const kinds = useCatalog((s) => s.catalog.protocols.connectionKinds);
  return (
    <div className="tiv-sheet">
      <h3 className="tiv-card__title">Legende</h3>
      <section aria-label="Verbindungsarten" className="tiv-card__body">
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
    </div>
  );
}

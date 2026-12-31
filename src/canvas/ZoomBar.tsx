import { Panel, useReactFlow, useViewportStore } from "@xyflow/react";
import {
  Box,
  LayoutGrid,
  LocateFixed,
  Maximize,
  Minus,
  Plus,
} from "lucide-react";
import { arrange } from "../engine/plan/layout";
import {
  simLocked,
  useCatalog,
  useSettings,
  useSim,
  useTopology,
  useUi,
  useEditLocked,
} from "../store";
import { Button } from "../ui/Button";
import { NODE_SIZE } from "../engine/plan/sizes";
import { measuredSizes, useFit } from "./fit";
import { BarUndo } from "./UndoTools";

/** Zoomleiste wie im Mockup: Verkleinern, Prozent, Vergrößern, Übersicht, dazu Sortieren im Modus Einfach. */
export function ZoomBar() {
  const { zoomIn, zoomOut, getNodes } = useReactFlow();
  const catalog = useCatalog((s) => s.catalog);
  const zoom = useViewportStore((s) => s.transform[2]);
  const locked = useEditLocked();
  const fit = useFit();
  const setSteered = useUi((s) => s.setSteered);
  // „Sortieren“ kennt keine Räume und würde das Gebäude auflösen (B-6)
  const built = useTopology((s) => s.topology.zones.some((z) => z.kind));
  const advanced = useSettings((s) => s.mode) === "advanced";
  return (
    <Panel position="bottom-left" className="tiv-zoom">
      <div role="group" aria-label="Ansicht" className="tiv-zoom__bar">
        <BarUndo />
        <Button
          className="tiv-zoom__round"
          aria-label="Verkleinern"
          onClick={() => {
            setSteered(true);
            void zoomOut();
          }}
        >
          <Minus size={16} aria-hidden="true" />
        </Button>
        <span className="tiv-zoom__level" aria-live="off">
          {Math.round(zoom * 100)}%
        </span>
        <Button
          className="tiv-zoom__round"
          aria-label="Vergrößern"
          onClick={() => {
            setSteered(true);
            void zoomIn();
          }}
        >
          <Plus size={16} aria-hidden="true" />
        </Button>
        <Button
          className="tiv-zoom__fit"
          onClick={() => {
            setSteered(false);
            fit();
          }}
        >
          <Maximize size={15} aria-hidden="true" />
          Übersicht
        </Button>
        {!advanced && (
          <Button
            className="tiv-zoom__fit"
            disabled={locked || built}
            title={
              built
                ? "Mit Räumen oder Stockwerken (Modus Erweitert) nicht möglich"
                : undefined
            }
            onClick={() => {
              const t = useTopology.getState();
              t.replace(
                arrange(
                  t.topology,
                  catalog,
                  NODE_SIZE,
                  measuredSizes(getNodes()),
                ),
              );
              // erst nach dem Neuzeichnen, sonst passt fitView auf die alten Positionen
              setTimeout(fit, 30);
            }}
          >
            <LayoutGrid size={15} aria-hidden="true" />
            Sortieren
          </Button>
        )}
        {advanced && (
          <Button
            className="tiv-zoom__fit"
            onClick={() => {
              useUi.getState().setView({ space: true });
            }}
          >
            <Box size={15} aria-hidden="true" />
            3D-Ansicht
          </Button>
        )}
      </div>
    </Panel>
  );
}

/** Übersicht in der Ansicht (H-4), beim Abspielen danach „Paket folgen“. */
export function ViewFit() {
  const fit = useFit();
  const playing = useSim((s) => simLocked(s.sim));
  const away = useUi((s) => s.steered) && playing;
  return (
    <ViewFitButton
      away={away}
      onClick={() => {
        useUi.getState().setSteered(playing && !away);
        if (!away) fit();
      }}
    />
  );
}

export function ViewFitButton({
  away = false,
  onClick,
}: {
  /** Die Fläche folgt gerade nicht, der Knopf bringt sie zum Paket zurück. */
  away?: boolean;
  onClick: () => void;
}) {
  const name = away ? "Paket folgen" : "Übersicht";
  const Icon = away ? LocateFixed : Maximize;
  return (
    <Panel position="top-right" className="tiv-viewer__fit">
      <Button aria-label={name} title={name} onClick={onClick}>
        <Icon size={20} aria-hidden="true" />
      </Button>
    </Panel>
  );
}

import { Panel, useReactFlow, useViewportStore } from "@xyflow/react";
import { Box, LayoutGrid, Minus, Plus } from "lucide-react";
import { arrange } from "../engine/layout";
import { useCatalog, useSettings, useTopology, useUi } from "../store";
import { Button } from "../ui/Button";
import { NODE_SIZE } from "./deviceStyle";
import { useEditLocked, useFit } from "./fit";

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
              // gemessene Kachelgrößen (Kartenmarken, Anschlüsse, Namenszeilen)
              const measured = new Map(
                getNodes().flatMap((n) =>
                  n.measured?.width && n.measured.height
                    ? [
                        [
                          n.id,
                          {
                            width: n.measured.width,
                            height: n.measured.height,
                          },
                        ],
                      ]
                    : [],
                ),
              );
              t.replace(arrange(t.topology, catalog, NODE_SIZE, measured));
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

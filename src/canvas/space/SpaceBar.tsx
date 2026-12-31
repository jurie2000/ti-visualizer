import { Panel } from "@xyflow/react";
import {
  Clapperboard,
  ImageDown,
  Maximize,
  Minus,
  Move3d,
  Plus,
  RotateCcw,
  RotateCw,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { useScenario, useUi } from "../../store";
import { Button } from "../../ui/Button";
import { BarUndo } from "../UndoTools";
import { ViewFitButton } from "../ZoomBar";
import { VIEW, type View } from "./stage";

/** Runder Knopf der Leiste mit Namen als Tooltip. */
function Round({
  name,
  Icon,
  disabled,
  onClick,
}: {
  name: string;
  Icon: LucideIcon;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      className="tiv-zoom__round"
      aria-label={name}
      title={name}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size={16} aria-hidden="true" />
    </Button>
  );
}

/** Leiste der 3D-Ansicht, beim Ansehen (H-1) nur der Knopf zum Einpassen. */
export function SpaceBar({
  viewOnly,
  failed,
  gap,
  onTurn,
  onZoom,
  onOverview,
  onPicture,
  children,
}: {
  viewOnly: boolean;
  /** Ohne WebGL gibt es nichts zu bewegen. */
  failed: boolean;
  /** Abstand der Stockwerke, fehlt ohne offenes Haus mit mehreren. */
  gap: { now: number; usual: number } | undefined;
  onTurn: (by: number) => void;
  onZoom: (factor: number) => void;
  onOverview: (view: View) => void;
  onPicture: () => void;
  children: ReactNode;
}) {
  const [tools, setTools] = useState(false);
  if (viewOnly)
    return (
      <ViewFitButton
        onClick={() => {
          onOverview(VIEW);
        }}
      />
    );
  return (
    <Panel position="bottom-left" className="tiv-zoom tiv-space__bars">
      {children}
      <div role="group" aria-label="3D-Ansicht" className="tiv-zoom__bar">
        <BarUndo />
        <Button
          className="tiv-zoom__fit"
          title="Drehen und zoomen"
          aria-expanded={tools}
          disabled={failed}
          onClick={() => {
            setTools(!tools);
          }}
        >
          <Move3d size={16} aria-hidden="true" />
          Drehen
        </Button>
        {tools && (
          <>
            <Round
              name="Nach links drehen"
              Icon={RotateCcw}
              disabled={failed}
              onClick={() => {
                onTurn(-Math.PI / 4);
              }}
            />
            <Round
              name="Nach rechts drehen"
              Icon={RotateCw}
              disabled={failed}
              onClick={() => {
                onTurn(Math.PI / 4);
              }}
            />
            <Round
              name="Verkleinern"
              Icon={Minus}
              disabled={failed}
              onClick={() => {
                onZoom(1.25);
              }}
            />
            <Round
              name="Vergrößern"
              Icon={Plus}
              disabled={failed}
              onClick={() => {
                onZoom(0.8);
              }}
            />
          </>
        )}
        <Button
          className="tiv-zoom__fit"
          disabled={failed}
          onClick={() => {
            onOverview(VIEW);
          }}
        >
          <Maximize size={16} aria-hidden="true" />
          Übersicht
        </Button>
        <Button
          className="tiv-zoom__fit"
          disabled={failed}
          onClick={() => {
            onOverview({ around: 0, down: 0.01 });
          }}
        >
          Von oben
        </Button>
        {gap && (
          <label className="tiv-floors__gap">
            Abstand
            <input
              type="range"
              min={150}
              max={Math.max(800, gap.usual)}
              step={10}
              value={gap.now}
              onChange={(e) => {
                useUi.getState().setView({ floorGap: Number(e.target.value) });
              }}
            />
          </label>
        )}
        <Button
          className="tiv-zoom__fit"
          title="Als Bild speichern"
          disabled={failed}
          onClick={onPicture}
        >
          <ImageDown size={16} aria-hidden="true" />
          Bild
        </Button>
        <Button
          variant="primary"
          className="tiv-zoom__fit tiv-space__scenario"
          onClick={() => {
            useScenario.getState().setOpen(true);
          }}
        >
          <Clapperboard size={16} aria-hidden="true" />
          Szenario
        </Button>
        <Button
          variant="primary"
          className="tiv-zoom__fit"
          onClick={() => {
            useUi.getState().setView({ space: false });
          }}
        >
          Zum Plan
        </Button>
      </div>
    </Panel>
  );
}

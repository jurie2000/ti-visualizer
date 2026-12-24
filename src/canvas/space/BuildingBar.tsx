import { useState } from "react";
import type { Place, Zone } from "../../schema";
import { Button } from "../../ui/Button";

export const AT_PLAN: Place = { dx: 0, dy: 0, turn: 0 };

/** Dreht das gewählte Gebäude und stellt es zurück an seinen Platz im Plan (R-10). */
export function BuildingBar({
  building,
  onPreview,
  onPlace,
}: {
  building: Zone;
  /** Vorschau während des Ziehens am Regler. */
  onPreview: (place: Place) => void;
  /** Übernimmt den Platz als einen Rückgängig-Schritt. */
  onPlace: (place: Place) => void;
}) {
  const place = building.place ?? AT_PLAN;
  const [turning, setTurning] = useState(false);
  const done = () => {
    if (turning) onPlace(place);
    setTurning(false);
  };
  return (
    <div
      role="group"
      aria-label={`${building.label ?? "Gebäude"} bewegen`}
      className="tiv-floors tiv-space__move"
    >
      <strong>{building.label ?? "Gebäude"}</strong>
      <span>mit der Maus ziehen oder mit Pfeiltasten verschieben</span>
      <label className="tiv-floors__gap">
        Drehen
        <input
          type="range"
          min={0}
          max={355}
          step={5}
          value={place.turn}
          aria-valuetext={`${String(place.turn)} Grad`}
          onChange={(e) => {
            setTurning(true);
            onPreview({ ...place, turn: Number(e.target.value) });
          }}
          onPointerUp={done}
          onKeyUp={done}
          onBlur={done}
        />
        {place.turn}°
      </label>
      <Button
        disabled={!place.dx && !place.dy && !place.turn}
        onClick={() => {
          onPlace(AT_PLAN);
        }}
      >
        Wie im Plan
      </Button>
    </div>
  );
}

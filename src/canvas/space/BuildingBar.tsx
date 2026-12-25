import { useState } from "react";
import type { Place, Zone } from "../../schema";
import { Button } from "../../ui/Button";

export const AT_PLAN: Place = { dx: 0, dy: 0, turn: 0 };

/** Dreht das gewählte Gebäude und stellt es zurück an seinen Platz im Plan (R-10). */
export function BuildingBar({
  building,
  clash,
  closed,
  onToggle,
  onPreview,
  onPlace,
}: {
  building: Zone;
  /** Steht in der Vorschau in einem anderen Gebäude (R-11). */
  clash: boolean;
  /** Von außen zu sehen, ohne Einblick (R-15). */
  closed: boolean;
  onToggle: () => void;
  /** Vorschau während des Ziehens am Regler. */
  onPreview: (place: Place) => void;
  /** Übernimmt den Platz als einen Rückgängig-Schritt. */
  onPlace: (place: Place) => void;
}) {
  const place = building.place ?? AT_PLAN;
  // Stand des Reglers beim Ziehen: -180 und 180 Grad sind derselbe Platz, der Griff bliebe sonst nicht liegen
  const [turning, setTurning] = useState<number>();
  const turn = turning ?? (place.turn > 180 ? place.turn - 360 : place.turn);
  const done = () => {
    if (turning !== undefined) onPlace(place);
    setTurning(undefined);
  };
  return (
    <div
      role="group"
      aria-label={`${building.label ?? "Gebäude"} bewegen`}
      className="tiv-floors tiv-space__move"
    >
      <strong>{building.label ?? "Gebäude"}</strong>
      <span role="status">
        {clash
          ? "steht im Weg, beim Loslassen rückt es daneben"
          : "mit der Maus ziehen oder mit Pfeiltasten verschieben"}
      </span>
      <label className="tiv-floors__gap">
        Drehen
        <input
          type="range"
          min={-180}
          max={180}
          step={5}
          value={turn}
          aria-valuetext={`${String(turn)} Grad`}
          onChange={(e) => {
            const to = Number(e.target.value);
            setTurning(to);
            // Die Datei kennt nur 0 bis 359 Grad
            onPreview({ ...place, turn: (to + 360) % 360 });
          }}
          onPointerUp={done}
          onKeyUp={done}
          onBlur={done}
        />
        {turn}°
      </label>
      <Button onClick={onToggle}>{closed ? "Öffnen" : "Schließen"}</Button>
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

import { LIMITS } from "../../schema";

/** Größe eines Geräteknotens in Flusskoordinaten (auch Anfangswert vor dem Messen). */
export const NODE_SIZE = { width: 148, height: 44 } as const;

/** Platz links neben einem Grundriss für den Namen des Stockwerks (B-1). */
export const FLOOR_NAME_WIDTH = 140;
/** Platz über einem Gebäude für seinen Namen (B-18), Schriftgröße in zone.css. */
export const BUILDING_NAME_HEIGHT = 80;
/** Platz rechts neben einem Grundriss für die Verweise am Steigschacht (B-8), Breite auch in zone.css. */
export const LINKS_WIDTH = 300;
/** Seite des Treppenhauses oder Fahrstuhls, der rechts oben am Stockwerk steht (B-15), auch in zone.css. */
export const ACCESS_SIZE = 120;

/** Hält eine Koordinate in den Grenzen der Datei. */
export const clampCoord = (v: number) =>
  Math.max(-LIMITS.coord, Math.min(LIMITS.coord, v));

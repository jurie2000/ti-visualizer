const MAC = /Mac|iPhone|iPad/.test(navigator.userAgent);
/** Anzeige des Kürzels; D10: auf macOS ⌘ statt Strg. */
export const label = (k: string) => (MAC ? `⌘${k}` : `Strg+${k}`);

/** Hilfe-Übersicht (M-25): auf dem Mac ⌃, denn ⌘H blendet das Fenster aus. */
export const OVERVIEW_KEY = MAC ? "⌃H" : "Strg+H";

/** Wiederherstellen: Safari öffnet mit ⌘Y den Verlauf. */
export const REDO = MAC ? "⌘⇧Z" : "Strg+Y";

/** Wo Strg+Z dem Browser gehört; Regler und Auswahlknöpfe kennen kein eigenes Rückgängig. */
export const OWN_UNDO =
  "input:not([type=range], [type=radio], [type=checkbox]), textarea, [contenteditable]:not([contenteditable=false]), dialog, [role=dialog], [role=menu]";

/** Eingabefelder, Dialoge und Menüs behalten ihre eigenen Tasten. */
export const OWN_KEYS =
  "input, textarea, select, [contenteditable]:not([contenteditable=false]), dialog, [role=dialog], [role=menu]";

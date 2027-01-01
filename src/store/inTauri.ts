/** Läuft die App im Tauri-Fenster (Mac, Windows)? Eigene Datei, sonst Zyklus mit `fileStore`. */
export const inTauri = () => "__TAURI_INTERNALS__" in window;

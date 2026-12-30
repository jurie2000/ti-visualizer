import { get, set } from "idb-keyval";
import { create } from "zustand";
import {
  initAutosave,
  restoreAutosave,
  saveNow,
  useAutosave,
} from "./autosave";
import { inTauri } from "./tauriFiles";

/** Merkt über das Neuladen hinweg, dass der Stand ohne Rückfrage zurückkommt. */
const KEY_UPDATE = "tiv-update";
/** Merkt, dass der Hinweis zum Installieren geschlossen wurde. */
const KEY_INSTALL = "install-hinweis";

/** Chrome und Edge; fehlt in den Typen von TypeScript. */
interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>;
}

interface PwaState {
  /** Aktiviert die neue Version; gesetzt, sobald eine bereitliegt. */
  update: (() => void) | undefined;
  /** Gesichert ist schon, die Warnung vor ungespeicherter Arbeit entfällt. */
  reloading: boolean;
  /** Die App startet ab jetzt ohne Internet. */
  offlineReady: boolean;
  /** Art des Hinweises zum Installieren, `undefined` ohne Hinweis. */
  install: InstallPrompt | "ios" | undefined;
}

export const usePwa = create<PwaState>(() => ({
  update: undefined,
  reloading: false,
  offlineReady: false,
  install: undefined,
}));

const installed = () => matchMedia("(display-mode: standalone)").matches;

/** Früh aufrufen: Chrome meldet die Installierbarkeit nur einmal je Aufruf der Seite. */
export function watchInstall(): void {
  if (inTauri()) return;
  // Nur in der installierten App: Firefox fragt den Benutzer danach
  if (installed()) {
    void navigator.storage.persist();
    return;
  }
  const offer = async (install: InstallPrompt | "ios") => {
    const closed = await get<unknown>(KEY_INSTALL).catch(() => undefined);
    if (closed === undefined) usePwa.setState({ install });
  };
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    void offer(e as InstallPrompt);
  });
  window.addEventListener("appinstalled", () => {
    usePwa.setState({ install: undefined });
  });
  // `standalone` gibt es nur auf iPhone und iPad, dort fehlt `beforeinstallprompt`
  if ("standalone" in navigator && !navigator.standalone) void offer("ios");
}

/** Schließt den Hinweis zum Installieren für immer. */
export async function dismissInstall(): Promise<void> {
  usePwa.setState({ install: undefined });
  await set(KEY_INSTALL, true).catch(() => undefined);
}

/** Sichert vor dem Neuladen, damit der Stand ohne Rückfrage zurückkommt. `false`, wenn das scheitert. */
export async function keepStand(): Promise<boolean> {
  // Eine offene Rückfrage hält den gesicherten Stand, sie kommt nach dem Laden wieder
  if (useAutosave.getState().start?.kind === "wiederherstellen") return true;
  useAutosave.setState({ failed: false });
  await saveNow();
  if (useAutosave.getState().failed) return false;
  sessionStorage.setItem(KEY_UPDATE, "1");
  usePwa.setState({ reloading: true });
  return true;
}

/**
 * Lädt die neue Version nach Zustimmung. Der Stand wird vorher gesichert und
 * danach ohne Rückfrage geholt. Schlägt das Sichern fehl, bleibt die alte Version.
 */
export async function applyUpdate(): Promise<void> {
  const { update } = usePwa.getState();
  if (!(await keepStand())) return;
  usePwa.setState({ update: undefined });
  update?.();
}

/** Wie `initAutosave`, holt nach einer Aktualisierung den Stand ohne Rückfrage zurück. */
export async function startAutosave(onRestored: () => void) {
  const updated = sessionStorage.getItem(KEY_UPDATE) !== null;
  sessionStorage.removeItem(KEY_UPDATE);
  const stop = await initAutosave();
  if (updated && useAutosave.getState().start?.kind === "wiederherstellen") {
    restoreAutosave();
    onRestored();
  }
  return stop;
}

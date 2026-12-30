import { z } from "zod";
import {
  MAX_FILE_BYTES,
  MESSAGES,
  pack,
  parse,
  parseData,
  serialize,
  unpack,
} from "../persistence";
import { showcases, type Showcase } from "../engine/scenario";
import type { Topology } from "../schema";
import { restoreAutosave, useAutosave } from "./autosave";
import { useCatalog } from "./catalogStore";
import { guardReplace, install, useOpen } from "./openFile";
import { suggestFileName } from "./fileStore";
import { keepStand } from "./pwa";
import { useSettings } from "./settingsStore";
import { useTopology } from "./topologyStore";
import { DEFAULT_VIEW, useUi } from "./uiStore";

/** Adresse der Ansicht (H-1), dahinter steht das gepackte Projekt. */
export const VIEW_HASH = "#/ansehen/";
/** Geteilte Links zeigen immer hierhin, auch aus der Desktop-App. */
const PUBLIC_URL = "https://jurie2000.github.io/ti-visualizer/";
/** Kopie aus der Ansicht, die der Editor nach dem Neuladen öffnet. */
const KEY_COPY = "tiv-kopie";
/** Auf dem Handy trotz Hinweis modellieren (H-8), gilt bis zum Schließen des Tabs. */
const KEY_EDIT = "tiv-modellieren";

/** Eintrag im Verlauf für den Editor auf dem Handy. */
const EDIT_HASH = "#/modellieren";

/** Womit die Ansicht beginnt: Szenario oder Aktion an einem Gerät. */
const Start = z.union([
  z.object({ scenario: z.string() }),
  z.object({ node: z.string(), action: z.string() }),
]);
export type Start = z.infer<typeof Start>;
const View = z.object({ start: Start.optional(), space: z.boolean() });
export type SharedView = z.infer<typeof View>;

/** Womit die Ansicht ohne Vorgabe beginnt: Szenario vor Ablauf, mit Gebäuden in 3D. */
export function defaultView(topology: Topology, flows: Showcase[]): SharedView {
  const [scenario] = topology.scenarios ?? [];
  const [flow] = flows;
  return {
    space: topology.zones.some((z) => z.kind),
    ...(scenario
      ? { start: { scenario: scenario.id } }
      : flow && { start: { node: flow.node, action: flow.action } }),
  };
}

const packed = (topology: Topology, view: SharedView) => {
  const file = JSON.parse(
    serialize(topology, useCatalog.getState().catalog),
  ) as object;
  // Ohne Einrückung bleibt der Code kleiner
  return pack(JSON.stringify({ ...file, view }));
};

/** Link und Inhalt des QR-Codes zum Projekt (H-6). */
export async function shareProject(topology: Topology, view: SharedView) {
  const { link, code } = await packed(topology, view);
  const url = PUBLIC_URL + VIEW_HASH;
  return {
    link: url + link,
    code: code && { text: url + code.head, digits: code.digits },
  };
}

/** Zeigt ein Projekt in der Ansicht; es steht danach in der Adresse, auch „Zurück“ geht. */
export async function viewTopology(topology: Topology) {
  const { catalog } = useCatalog.getState();
  const view = defaultView(topology, showcases(topology, catalog));
  location.hash = VIEW_HASH + (await packed(topology, view)).link;
}

/** Datei in der Ansicht öffnen. Gibt den Grund zurück, wenn es nicht geht. */
export async function viewFile(file: File): Promise<string | undefined> {
  if (file.size > MAX_FILE_BYTES) return MESSAGES.tooBig;
  try {
    const r = parse(await file.text(), useCatalog.getState().catalog);
    if (!r.ok) return r.reason;
    await viewTopology(r.topology);
  } catch {
    return "Die Datei konnte nicht gelesen werden.";
  }
  return undefined;
}

async function read(content: string) {
  const text = await unpack(content);
  if (text === undefined)
    return {
      ok: false,
      reason:
        "Der Link ist unvollständig oder beschädigt. Manche Programme kürzen lange Links. Lass ihn dir noch einmal schicken, am besten als QR-Code oder Datei.",
    } as const;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: MESSAGES.json } as const;
  }
  const { view: raw, ...file } = Object(data) as { view?: unknown };
  const r = parseData(file, useCatalog.getState().catalog);
  if (!r.ok) return r;
  const view = View.safeParse(raw);
  return { ...r, view: view.success ? view.data : undefined };
}

export type Opened =
  | { ok: false; reason: string }
  | { ok: true; view: SharedView; incomplete: boolean };

/** Öffnet das Projekt aus der Adresse in der Ansicht, geprüft wie eine Datei (H-7). */
export async function openShared(content: string): Promise<Opened> {
  const r = await read(content);
  if (!r.ok) return r;
  // Räume, 3D und Szenarien gibt es nur in Erweitert (B-16, R-1, S-5)
  useSettings.getState().set({ mode: "advanced" });
  install(r.topology, null, null);
  const flows = showcases(r.topology, useCatalog.getState().catalog);
  const view = r.view ?? defaultView(r.topology, flows);
  useUi
    .getState()
    .setView({ ...DEFAULT_VIEW, handles: false, space: view.space });
  return {
    ok: true,
    view,
    incomplete: r.findings.some((f) => f.severity !== "Hinweis"),
  };
}

/** Tippen und kleiner Bildschirm: Tablets ab 600 Pixeln kurzer Seite zählen nicht (H-8). */
export const isPhone = () =>
  matchMedia("(pointer: coarse)").matches &&
  Math.min(screen.width, screen.height) < 600;

/** Oberfläche zur Adresse: Ansicht für geteilte Projekte und auf dem Handy, sonst der Editor. */
export function surface(): "viewer" | "editor" {
  const { hash } = location;
  if (hash.startsWith(VIEW_HASH)) return "viewer";
  const own = hash === "" || hash === "#/" || hash === "#";
  return own && isPhone() && sessionStorage.getItem(KEY_EDIT) === null
    ? "viewer"
    : "editor";
}

/**
 * Editor und Ansicht teilen sich die Stores und laufen deshalb nie zugleich: Der
 * Wechsel lädt die Seite neu, vorher ist die Arbeit im Editor gesichert (H-7).
 */
export function watchSurface() {
  const started = surface();
  window.addEventListener("hashchange", (e) => {
    // „Zurück“ aus dem Editor führt auf dem Handy wieder zur Startseite der Ansicht
    const own = location.hash === "" || location.hash === "#/";
    if (own && e.oldURL.endsWith(EDIT_HASH))
      sessionStorage.removeItem(KEY_EDIT);
    if (surface() === started) return;
    if (started === "viewer") location.reload();
    else void toViewer();
  });
}

async function toViewer() {
  if (await keepStand()) location.reload();
  else history.back();
}

/** Von der Ansicht in den Editor, mit `content` als Kopie des gezeigten Projekts. */
export function startEditor(content?: string) {
  sessionStorage.setItem(KEY_EDIT, "1");
  if (content) sessionStorage.setItem(KEY_COPY, content);
  location.hash = EDIT_HASH;
}

/** Vom Editor auf dem Handy zurück in die Ansicht (H-8), mit dem eigenen Projekt, falls es eins gibt. */
export function leaveEditor() {
  sessionStorage.removeItem(KEY_EDIT);
  const { topology } = useTopology.getState();
  if (topology.nodes.length > 0) {
    void viewTopology(topology);
    return;
  }
  // Der Eintrag im Verlauf führt nicht noch einmal in den Editor
  if (location.hash === "" || location.hash === "#/") void toViewer();
  else location.hash = "#/";
}

/**
 * Öffnet im Editor die Kopie aus der Ansicht. Ein gesicherter eigener Stand liegt
 * dann schon auf der Fläche, der Schutzdialog fragt vor dem Ersetzen nach ihm.
 */
export async function openCopy(onRestored: () => void) {
  const content = sessionStorage.getItem(KEY_COPY);
  sessionStorage.removeItem(KEY_COPY);
  if (!content) return;
  const r = await read(content);
  if (!r.ok) return;
  if (useAutosave.getState().start?.kind === "wiederherstellen") {
    restoreAutosave();
    onRestored();
  }
  guardReplace(() => {
    install(r.topology, null, null);
    if (r.topology.zones.some((z) => z.kind))
      useSettings.getState().set({ mode: "advanced" });
    if (r.findings.length === 0) return;
    const found = {
      fileName: suggestFileName(r.topology),
      list: r.findings,
    };
    useOpen.setState({ findings: found, imported: found });
  });
}

/** Datei zum Weitergeben, ohne Einstellungen und ohne den Stand „gespeichert“ zu ändern. */
export const projectFile = (topology: Topology) =>
  new Blob([serialize(topology, useCatalog.getState().catalog)], {
    type: "application/json",
  });

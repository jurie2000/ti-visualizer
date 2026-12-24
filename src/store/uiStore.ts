import { create } from "zustand";
import type { ZoneKind, ZoneShape } from "../schema";

export type Selection =
  | { kind: "node" | "edge" | "zone"; id: string }
  /** Mehrere Geräte, aufgezogen oder mit Umschalt/Strg angeklickt (Issue #220). */
  | { kind: "multi"; ids: string[] }
  | undefined;

/** Werkzeug der Zonenleiste: Form einer einfachen Zone oder bauliche Art (B-1). */
export type ZoneTool = ZoneShape | ZoneKind;

/** Gewählte Aktion aus dem Kontextmenü; der Player (T-405) spielt sie ab. */
export interface PendingAction {
  nodeId: string;
  actionId: string;
  /** Wahl der Nutzer, wenn mehrere Terminals passen (Regelwerk 6.0). */
  terminal?: string;
}

/** Ansicht-Schalter (T-713a): flüchtig, nicht in der Datei. */
export interface ViewSettings {
  edges: boolean;
  zones: boolean;
  handles: boolean;
  minimap: boolean;
  /** Isometrische Ansicht (I-1): nur Darstellung, sperrt die Lagebearbeitung. */
  iso: boolean;
  /** 3D-Ansicht (R-1): nur Darstellung, sperrt die Lagebearbeitung. */
  space: boolean;
  /** Grundriss (B-7, B-18): ID des einzeln gezeigten Stockwerks oder Gebäudes, `undefined` zeigt alle. */
  floor: string | undefined;
  /** Abstand der Stockwerke in der isometrischen Ansicht (B-10), in Flusskoordinaten; `undefined` nach ihrer Tiefe (B-13). */
  floorGap: number | undefined;
  /** Kantenführung (T-713b). */
  route: "curve" | "ortho";
  /** Protokoll-Labels an den Kanten (T-713b). */
  labels: "all" | "key" | "none";
}

export const DEFAULT_VIEW: ViewSettings = {
  edges: true,
  zones: true,
  handles: true,
  minimap: true,
  iso: false,
  space: false,
  floor: undefined,
  floorGap: undefined,
  route: "curve",
  labels: "all",
};

/** Bis zu dieser Fensterbreite öffnet die Begleitkarte eingeklappt: sie würde die Fläche zudecken (#363). */
export const GUIDE_MIN_WIDTH = 900;

/** Flüchtiger Oberflächenzustand: nicht gespeichert, nicht Teil des Verlaufs. */
export const useUi = create<{
  selection: Selection;
  /** Name des offenen Dialogs oder Panels, `undefined` wenn keiner offen ist. */
  dialog: string | undefined;
  pendingAction: PendingAction | undefined;
  /** Tutorial-Karte sichtbar (FR-20); der Fortschritt steht in den Einstellungen. */
  tutorial: boolean;
  /** Begleitkarte zum geöffneten Preset (#363), `undefined` ohne Begleitdaten. `done`: Index der abgehakten Aufgaben. */
  guide:
    | { preset: string; view: "open" | "mini" | "closed"; done: number[] }
    | undefined;
  /** Aktionen, die bei Tutorial oder Begleitkarte bis zum Ende durchliefen (Prüfung der Aktions-Schritte). */
  played: string[];
  /** Anschluss, von dem ein Klick im Detailpanel das Verbinden gestartet hat (A-3: der PortPicker wählt ihn vor). */
  connectPort: { node: string; port: string } | undefined;
  /** Gewähltes Zonen-Werkzeug (T-715): Form oder Art der Zone, die als Nächstes aufgezogen wird. */
  zoneTool: ZoneTool | undefined;
  /** Zone, deren Anfasser gerade gezogen wird (T-716), samt vorläufiger Lage und Größe bis zum Loslassen. */
  zoneResize:
    { id: string; x: number; y: number; w: number; h: number } | undefined;
  setZoneResize: (
    r: { id: string; x: number; y: number; w: number; h: number } | undefined,
  ) => void;
  /** Ebene ist nicht flach, auch während sie zurückkippt (I-6). */
  tilted: boolean;
  setTilted: (tilted: boolean) => void;
  view: ViewSettings;
  setView: (patch: Partial<ViewSettings>) => void;
  select: (selection: Selection) => void;
  setZoneTool: (tool: ZoneTool | undefined) => void;
  startAction: (action: PendingAction | undefined) => void;
  openDialog: (dialog: string | undefined) => void;
  /** Ein- und Ausschalten setzt die gespielten Aktionen zurück und schließt die Begleitkarte. */
  setTutorial: (on: boolean) => void;
  setGuide: (preset: string) => void;
  setGuideView: (view: "open" | "mini" | "closed") => void;
  /** Hakt Aufgaben ab; ein Haken bleibt bis zum nächsten Öffnen. */
  tickGuide: (tasks: number[]) => void;
  markPlayed: (actionId: string) => void;
  setConnectPort: (p: { node: string; port: string } | undefined) => void;
}>((set) => ({
  selection: undefined,
  dialog: undefined,
  pendingAction: undefined,
  tutorial: false,
  guide: undefined,
  played: [],
  connectPort: undefined,
  zoneTool: undefined,
  zoneResize: undefined,
  tilted: false,
  setTilted: (tilted) => {
    set({ tilted });
  },
  view: DEFAULT_VIEW,
  setView: (patch) => {
    set((s) => ({ view: { ...s.view, ...patch } }));
  },
  select: (selection) => {
    set({ selection });
  },
  startAction: (pendingAction) => {
    set({ pendingAction });
  },
  openDialog: (dialog) => {
    set({ dialog });
  },
  setTutorial: (tutorial) => {
    set({ tutorial, played: [], guide: undefined });
  },
  setGuide: (preset) => {
    const view = window.innerWidth > GUIDE_MIN_WIDTH ? "open" : "mini";
    set({ guide: { preset, view, done: [] }, played: [] });
  },
  setGuideView: (view) => {
    set((s) => (s.guide ? { guide: { ...s.guide, view } } : {}));
  },
  tickGuide: (tasks) => {
    set((s) => {
      const add = tasks.filter((i) => !s.guide?.done.includes(i));
      return s.guide && add.length > 0
        ? { guide: { ...s.guide, done: [...s.guide.done, ...add] } }
        : {};
    });
  },
  setZoneTool: (zoneTool) => {
    set({ zoneTool });
  },
  setZoneResize: (zoneResize) => {
    set({ zoneResize });
  },
  setConnectPort: (connectPort) => {
    set({ connectPort });
  },
  markPlayed: (actionId) => {
    set((s) => ({ played: [...new Set([...s.played, actionId])] }));
  },
}));

/** Ebene ist isometrisch oder kippt noch zurück: die Lage bleibt gesperrt (I-4, I-6). */
export const isoActive = (s: { view: { iso: boolean }; tilted: boolean }) =>
  s.view.iso || s.tilted;

/** Räumliche Ansicht, isometrisch oder 3D: In ihr lässt sich nichts ablegen oder verschieben (I-4, R-1). */
export const spatial = (s: {
  view: { iso: boolean; space: boolean };
  tilted: boolean;
}) => isoActive(s) || s.view.space;

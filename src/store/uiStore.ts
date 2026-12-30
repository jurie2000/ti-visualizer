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

/** Aktion der linken Leiste in 3D und die Geräte, an denen sie möglich ist (R-20). */
export interface Aim {
  action: string;
  nodes: string[];
  /** Angeklickt: der nächste Klick auf eines der Geräte spielt sie ab. */
  waiting: boolean;
}

/** Ansicht-Schalter (T-713a): flüchtig, nicht in der Datei. */
export interface ViewSettings {
  edges: boolean;
  zones: boolean;
  handles: boolean;
  minimap: boolean;
  /** 3D-Ansicht (R-1): nur Darstellung, sperrt die Lagebearbeitung. */
  space: boolean;
  /** Kulisse der 3D-Ansicht (R-18). */
  scenery: boolean;
  /** Grundriss (B-7, B-18): ID des einzeln gezeigten Stockwerks oder Gebäudes, `undefined` zeigt alle. */
  floor: string | undefined;
  /** Abstand der Stockwerke in der 3D-Ansicht (R-2), in Flusskoordinaten; `undefined` nach ihrer Tiefe. */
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
  space: false,
  scenery: true,
  floor: undefined,
  floorGap: undefined,
  route: "curve",
  labels: "all",
};

/** Bis zu dieser Fensterbreite deckt die offene Karte die Fläche zu, sie weicht ihr dann nicht aus (#363). */
export const GUIDE_MIN_WIDTH = 900;

/** Flüchtiger Oberflächenzustand: nicht gespeichert, nicht Teil des Verlaufs. */
export const useUi = create<{
  selection: Selection;
  /** Name des offenen Dialogs oder Panels, `undefined` wenn keiner offen ist. */
  dialog: string | undefined;
  /** Zuletzt von außen angefordertes Menü der Seitenleiste, je Anforderung ein neues Objekt (M-18). */
  menu: { name: string } | undefined;
  openMenu: (name: string) => void;
  /** Geräte des aufgeklappten Befunds, im Plan umrandet (M-18). */
  marked: string[];
  mark: (ids: string[]) => void;
  pendingAction: PendingAction | undefined;
  aim: Aim | undefined;
  setAim: (aim: Aim | undefined) => void;
  /** Der Plan wurde beim Abspielen von Hand verschoben oder gezoomt und folgt nicht mehr (B-11). */
  steered: boolean;
  setSteered: (steered: boolean) => void;
  /** Tutorial-Karte sichtbar (FR-20); der Fortschritt steht in den Einstellungen. */
  tutorial: boolean;
  /** Begleitkarte zum geöffneten Preset (#363), `undefined` ohne Begleitdaten. `done`: Index der abgehakten Aufgaben. */
  guide:
    | { preset: string; view: "open" | "mini" | "closed"; done: number[] }
    | undefined;
  /** Aktionen, die bei Tutorial oder Begleitkarte bis zum Ende durchliefen (Prüfung der Aktions-Schritte). */
  played: string[];
  /** Anschluss, von dem ein Klick im Detailpanel das Verbinden gestartet hat (A-3: der PortPicker wählt ihn vor). */
  /** Antippen wählt Geräte dazu oder ab, statt die Auswahl zu ersetzen (M-12). */
  multi: boolean;
  connectPort: { node: string; port?: string } | undefined;
  /** Gewähltes Zonen-Werkzeug (T-715): Form oder Art der Zone, die als Nächstes aufgezogen wird. */
  zoneTool: ZoneTool | undefined;
  /** Zone, deren Anfasser gerade gezogen wird (T-716), samt vorläufiger Lage und Größe bis zum Loslassen. */
  zoneResize:
    { id: string; x: number; y: number; w: number; h: number } | undefined;
  /** Zone, deren Name im Plan gerade bearbeitet wird (#554); `fresh` direkt nach dem Aufziehen (#437). */
  naming: { id: string; fresh: boolean } | undefined;
  /** Wählt die Zone und macht ihren Namen im Plan bearbeitbar. */
  nameZone: (id: string, fresh?: boolean) => void;
  stopNaming: () => void;
  setZoneResize: (
    r: { id: string; x: number; y: number; w: number; h: number } | undefined,
  ) => void;
  view: ViewSettings;
  setView: (patch: Partial<ViewSettings>) => void;
  select: (selection: Selection) => void;
  /** Beginnt und endet ohne Auswahl. */
  setMulti: (multi: boolean) => void;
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
  setConnectPort: (p: { node: string; port?: string } | undefined) => void;
}>((set) => ({
  selection: undefined,
  multi: false,
  dialog: undefined,
  menu: undefined,
  openMenu: (name) => {
    set({ menu: { name } });
  },
  marked: [],
  mark: (marked) => {
    set({ marked });
  },
  pendingAction: undefined,
  aim: undefined,
  setAim: (aim) => {
    set({ aim });
  },
  steered: false,
  setSteered: (steered) => {
    set({ steered });
  },
  tutorial: false,
  guide: undefined,
  played: [],
  connectPort: undefined,
  zoneTool: undefined,
  zoneResize: undefined,
  naming: undefined,
  view: DEFAULT_VIEW,
  setView: (patch) => {
    set((s) => ({ view: { ...s.view, ...patch } }));
  },
  setMulti: (multi) => {
    set({ multi, selection: undefined, naming: undefined });
  },
  select: (selection) => {
    set({ selection, naming: undefined, marked: [] });
  },
  nameZone: (id, fresh = false) => {
    set({ selection: { kind: "zone", id }, naming: { id, fresh } });
  },
  stopNaming: () => {
    set({ naming: undefined });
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
    set({ guide: { preset, view: "mini", done: [] }, played: [] });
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

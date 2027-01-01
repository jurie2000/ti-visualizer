import { create } from "zustand";
import type { Chapter } from "../schema";
import { simLocked, useSim } from "./simStore";
import { useUi } from "./uiStore";

/** Dauer des Wegs vor einem Kapitel; in dieser Zeit steht auch sein Text da. */
export const wayMs = ({ chapters, at }: ScenarioRun) => {
  const kind = chapters[at]?.kind;
  if (kind === "hubschrauber") return 15_000;
  return kind === "rettungswagen" ? 7500 : 5500;
};

export interface ScenarioRun {
  chapters: readonly Chapter[];
  /** Index des laufenden Kapitels. */
  at: number;
  /** Erst der Weg, dann die Aktion; `halt` hält mit Grund an. */
  phase: "weg" | "aktion" | "halt" | "ende";
  reason?: string;
  /** Verstrichene Zeit des Wegs bis zur letzten Pause. */
  elapsed: number;
  /** Beginn seit der letzten Pause, `undefined` angehalten. */
  since: number | undefined;
}

/** Szenario-Karte und laufendes Szenario: flüchtig, nicht in der Datei. */
export const useScenario = create<{
  open: boolean;
  /** Gewähltes Szenario, ohne Wahl das erste. */
  id: string | undefined;
  run: ScenarioRun | undefined;
  /** Solange der Editor offen ist: nimmt eine Aktion als Kapitel auf, statt sie zu starten (S-4). */
  record: ((chapter: Omit<Chapter, "id">) => void) | undefined;
  /** Schließen beendet auch das laufende Szenario. */
  setOpen: (open: boolean) => void;
  choose: (id: string | undefined) => void;
  start: (chapters: readonly Chapter[], at?: number) => void;
  arrive: () => void;
  /** Nächstes Kapitel oder Ende. */
  next: () => void;
  halt: (reason: string) => void;
  /** Hält den Weg an oder setzt ihn fort. */
  toggleWay: () => void;
  stop: () => void;
}>((set, get) => ({
  open: false,
  id: undefined,
  run: undefined,
  record: undefined,
  setOpen: (open) => {
    if (!open) get().stop();
    set({ open });
  },
  choose: (id) => {
    get().stop();
    set({ id });
  },
  start: (chapters, at = 0) => {
    if (chapters.length === 0) return;
    // Erst das Szenario, sonst hielte das Schließen des Ablaufs es an
    set({
      run: { chapters, at, phase: "weg", elapsed: 0, since: performance.now() },
    });
    useSim.getState().close();
    // Das Detailpanel gibt die Fläche für die Figuren frei
    useUi.getState().select(undefined);
  },
  arrive: () => {
    set(({ run }) => ({
      run: run && { ...run, phase: "aktion", since: undefined },
    }));
  },
  next: () => {
    const { run } = get();
    if (!run) return;
    set({
      run:
        run.at + 1 < run.chapters.length
          ? {
              chapters: run.chapters,
              at: run.at + 1,
              phase: "weg",
              elapsed: 0,
              since: performance.now(),
            }
          : { ...run, phase: "ende", since: undefined },
    });
    // Übersprungen: der angefangene Ablauf endet
    if (simLocked(useSim.getState().sim)) useSim.getState().close();
  },
  halt: (reason) => {
    set(({ run }) => ({
      run: run && { ...run, phase: "halt", reason, since: undefined },
    }));
  },
  toggleWay: () => {
    set(({ run }) => {
      if (run?.phase !== "weg") return {};
      const now = performance.now();
      return {
        run:
          run.since === undefined
            ? { ...run, since: now }
            : {
                ...run,
                elapsed: run.elapsed + now - run.since,
                since: undefined,
              },
      };
    });
  },
  stop: () => {
    if (!get().run) return;
    set({ run: undefined });
    useSim.getState().close();
  },
}));

/** Anteil des Wegs von 0 bis 1. */
export const wayShare = (run: ScenarioRun) =>
  run.phase === "weg"
    ? Math.min(
        (run.elapsed +
          (run.since === undefined ? 0 : performance.now() - run.since)) /
          wayMs(run),
        1,
      )
    : 1;

/** Links auf der Fläche steht eine offene Karte. */
export const cardOpen = () =>
  useScenario.getState().open || useUi.getState().guide?.view === "open";

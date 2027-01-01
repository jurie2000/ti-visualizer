// Zustandsautomat (Regelwerk 7, FR-9, FR-10)

export type Tempo = number;
export const TEMPO_MIN = 0.1;
export const TEMPO_MAX = 0.5;
type SimStatus = "idle" | "running" | "paused" | "done" | "cancelled";
export interface Sim {
  status: SimStatus;
  /** Index des aktuellen Schritts. */
  step: number;
  tempo: Tempo;
}
export type SimEvent =
  | "start"
  | "pause"
  | "resume"
  | "next"
  | "prev"
  | "cancel"
  | { tempo: Tempo }
  | { goto: number };

export const IDLE: Sim = { status: "idle", step: 0, tempo: TEMPO_MAX };

/**
 * Laufzeit des Pakets je Teilstrecke im Plan: gleiches Tempo auf kurzen und langen
 * Leitungen (#495), im ganzen Schritt mindestens drei Viertel der Verweildauer.
 */
export function travelTimes(lengths: readonly number[], tempo: Tempo) {
  const raw = lengths.map((l) => 200 + l * 0.5);
  const sum = raw.reduce((a, b) => a + b, 0);
  const scale = Math.max(1, 1500 / sum) / tempo;
  return raw.map((ms) => ms * scale);
}

/** Verweildauer je Schritt beim Abspielen. */
export const stepDelayMs = (tempo: Tempo) => 2000 / tempo;

/**
 * `idle → running(n) ⇄ paused → done | cancelled`; Abbrechen gilt aus jedem Zustand.
 * `halt` ist der Schritt mit dem Ausfall, dahinter geht es nicht weiter (#652).
 */
export function simStep(
  sim: Sim,
  ev: SimEvent,
  total: number,
  halt?: number,
): Sim {
  const { status } = sim;
  if (typeof ev === "object") {
    if ("tempo" in ev) return { ...sim, tempo: ev.tempo };
    // wie „prev“: aus done Pause auf dem Zielschritt, sonst bleibt der Status
    if (status !== "running" && status !== "paused" && status !== "done")
      return sim;
    return {
      ...sim,
      status: status === "done" ? "paused" : status,
      step: Math.min(Math.max(0, ev.goto), halt ?? total - 1),
    };
  }
  if (ev === "cancel") return { ...sim, status: "cancelled" };
  if (status === "cancelled") return sim;
  switch (ev) {
    case "start":
      return status === "idle" && total > 0
        ? { ...sim, status: "running", step: 0 }
        : sim;
    case "pause":
      return status === "running" ? { ...sim, status: "paused" } : sim;
    case "resume":
      return status === "paused" ? { ...sim, status: "running" } : sim;
    case "next":
      if (status !== "running" && status !== "paused") return sim;
      if (halt !== undefined && sim.step >= halt)
        return status === "running" ? { ...sim, status: "paused" } : sim;
      return sim.step + 1 >= total
        ? { ...sim, status: "done", step: total - 1 }
        : { ...sim, step: sim.step + 1 };
    case "prev":
      // aus done zurück: Pause auf dem letzten Schritt, damit er sichtbar bleibt
      if (status === "done") return { ...sim, status: "paused" };
      return status === "running" || status === "paused"
        ? { ...sim, step: Math.max(0, sim.step - 1) }
        : sim;
  }
}

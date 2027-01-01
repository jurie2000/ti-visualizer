import { describe, expect, it } from "vitest";
import {
  IDLE,
  simStep,
  stepDelayMs,
  travelTimes,
  type Sim,
  type SimEvent,
} from "./player";

describe("Halt an der Störung (#652)", () => {
  const halt = (...evs: Parameters<typeof simStep>[1][]) =>
    evs.reduce<Sim>((s, e) => simStep(s, e, 5, 2), IDLE);

  it("weiter am Ausfall pausiert statt weiterzugehen", () => {
    expect(halt("start", "next", "next", "next")).toMatchObject({
      status: "paused",
      step: 2,
    });
  });

  it("ein Sprung dahinter endet am Ausfall", () => {
    expect(halt("start", { goto: 4 }).step).toBe(2);
  });
});

describe("Zustandsautomat (FR-9, FR-10)", () => {
  const run = (...evs: SimEvent[]) =>
    evs.reduce<Sim>((s, e) => simStep(s, e, 3), IDLE);

  it("läuft von idle über running und paused bis done", () => {
    expect(run("start")).toMatchObject({ status: "running", step: 0 });
    expect(run("start", "pause")).toMatchObject({ status: "paused" });
    expect(run("start", "pause", "resume")).toMatchObject({
      status: "running",
    });
    expect(run("start", "next", "next")).toMatchObject({
      step: 2,
      status: "running",
    });
    expect(run("start", "next", "next", "next")).toMatchObject({
      status: "done",
      step: 2,
    });
  });

  it("Sprung auf einen Schritt (#260): Status bleibt, aus done Pause, begrenzt", () => {
    expect(run("start", { goto: 2 })).toMatchObject({
      status: "running",
      step: 2,
    });
    expect(run("start", "pause", { goto: 1 })).toMatchObject({
      status: "paused",
      step: 1,
    });
    expect(run("start", "next", "next", "next", { goto: 0 })).toMatchObject({
      status: "paused",
      step: 0,
    });
    expect(run("start", { goto: 9 }).step).toBe(2);
    expect(run("start", { goto: -1 }).step).toBe(0);
    expect(run({ goto: 1 }).status).toBe("idle");
    expect(run("start", "cancel", { goto: 1 }).status).toBe("cancelled");
  });

  it("Schritt zurück bleibt bei 0 und öffnet done wieder", () => {
    expect(run("start", "prev")).toMatchObject({ step: 0 });
    expect(run("start", "next", "prev")).toMatchObject({ step: 0 });
    expect(run("start", "next", "next", "next", "prev")).toMatchObject({
      status: "paused",
      step: 2,
    });
  });

  it("Tempo ändert die Verweildauer", () => {
    expect(run({ tempo: 2 }).tempo).toBe(2);
    expect(stepDelayMs(2)).toBeLessThan(stepDelayMs(0.5));
  });

  it("[#495] lange Strecken dauern länger, kurze Schritte füllen ihre Zeit", () => {
    const [short = 0, long = 0] = travelTimes([100, 3000], 0.5);
    expect(short).toBe(500);
    expect(long).toBe(3400);
    expect(travelTimes([100], 1)).toEqual([1500]);
  });

  it.each<[string, SimEvent[]]>([
    ["idle", []],
    ["running", ["start"]],
    ["paused", ["start", "pause"]],
    ["done", ["start", "next", "next", "next"]],
    ["cancelled", ["cancel"]],
  ])("Abbrechen aus %s führt nach cancelled", (_, evs) => {
    expect(run(...evs, "cancel").status).toBe("cancelled");
  });

  it("cancelled ist endgültig", () => {
    expect(run("cancel", "start", "resume", "next").status).toBe("cancelled");
  });
});

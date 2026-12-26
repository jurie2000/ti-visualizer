import { describe, expect, it } from "vitest";
import { viewportFor } from "./follow";
import { pathLength } from "./route";

const size = { width: 1300, height: 550 };
const margins = { top: 64, right: 24, bottom: 64, left: 24 };
const area = { x: 0, y: 0, width: 1000, height: 1000 };

describe("Ansicht folgt der Simulation (#495)", () => {
  it("bleibt stehen, wenn der Schritt schon frei zu sehen ist", () => {
    const now = { x: 100, y: 100, zoom: 0.3 };
    expect(viewportFor(area, now, size, margins)).toBeUndefined();
  });

  it("zeigt einen verdeckten Schritt ganz, frei von den Rändern", () => {
    const now = { x: 100, y: 300, zoom: 0.36 };
    const next = viewportFor(area, now, size, margins);
    if (!next) throw new Error("Die Ansicht muss nachrücken");
    expect(next.y).toBeGreaterThanOrEqual(64);
    expect(next.y + 1000 * next.zoom).toBeLessThanOrEqual(550 - 64);
    expect(viewportFor(area, next, size, margins)).toBeUndefined();
  });

  it("vergrößert nicht über 100 %", () => {
    const small = { x: 5000, y: 5000, width: 50, height: 50 };
    const next = viewportFor(small, { x: 0, y: 0, zoom: 1 }, size, margins);
    expect(next?.zoom).toBe(1);
  });
});

describe("Länge eines Wegs", () => {
  it("zählt alle Abschnitte", () => {
    expect(pathLength("M 0,0 L 30,40 L 30,-60")).toBe(150);
  });
});

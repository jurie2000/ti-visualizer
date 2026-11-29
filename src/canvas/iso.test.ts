import { describe, expect, it } from "vitest";
import { isoBounds } from "./iso";

describe("I-3 isoBounds", () => {
  it("projiziert ein Quadrat zur Raute: doppelt so breit wie hoch", () => {
    const b = isoBounds({ x: 0, y: 0, width: 100, height: 100 });
    expect(b.width).toBeCloseTo(100 * Math.SQRT2);
    expect(b.height).toBeCloseTo(b.width / 2);
  });

  it("enthält alle vier projizierten Ecken des verschobenen Rechtecks", () => {
    const b = isoBounds({ x: 40, y: -20, width: 200, height: 60 });
    // Ecke links oben und rechts unten liegen auf den Rändern der Höhe
    expect(b.y).toBeCloseTo(((40 - 20) * Math.SQRT1_2) / 2);
    expect(b.y + b.height).toBeCloseTo(((240 + 40) * Math.SQRT1_2) / 2);
    expect(b.x).toBeCloseTo((40 - 40) * Math.SQRT1_2);
    expect(b.x + b.width).toBeCloseTo((240 + 20) * Math.SQRT1_2);
  });
});

import { describe, expect, it } from "vitest";
import { ISO, isoBounds, tilt, untilt } from "./iso";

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

describe("I-6 tilt", () => {
  it("0 liegt flach, 1 ist die isometrische Projektion", () => {
    expect(tilt(0)).toBe("scaleY(1) rotate(0deg)");
    expect(tilt(1)).toBe(ISO);
    expect(tilt(0.5)).toBe("scaleY(0.75) rotate(22.5deg)");
  });

  it("untilt kehrt tilt um (I-8)", () => {
    expect(untilt(0)).toBe("rotate(0deg) scaleY(1)");
    expect(untilt(1)).toBe("rotate(-45deg) scaleY(2)");
  });
});

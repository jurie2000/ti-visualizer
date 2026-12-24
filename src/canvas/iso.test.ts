import { describe, expect, it } from "vitest";
import type { Node } from "@xyflow/react";
import { stackOf } from "../engine/zones";
import { loadCatalog } from "../schema";
import {
  isoBounds,
  isoNodes,
  tilt,
  untilt,
  stackEdges,
  stackNodes,
} from "./iso";
import { toFlow } from "./toFlow";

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
    expect(tilt(1)).toBe("scaleY(0.5) rotate(45deg)");
    expect(tilt(0.5)).toBe("scaleY(0.75) rotate(22.5deg)");
  });

  it("untilt kehrt tilt um (I-8)", () => {
    expect(untilt(0)).toBe("rotate(0deg) scaleY(1)");
    expect(untilt(1)).toBe("rotate(-45deg) scaleY(2)");
  });
});

describe("B-9 stackNodes, stackEdges", () => {
  const { topology } =
    loadCatalog().presets.find((x) => x.id === "klinikum") ??
    expect.fail("Preset klinikum fehlt");
  const flat = toFlow(topology, loadCatalog(), undefined);
  const stack = stackOf(topology.zones, 420);
  const up = {
    nodes: stackNodes(flat.nodes, stack),
    edges: stackEdges(flat.edges, topology.nodes, stack),
  };

  it("hebt Verbindungen im Steigschacht senkrecht an", () => {
    // Senkrecht in der Projektion heißt: gleicher Versatz in x und y
    const via = up.edges.find((e) => e.id === "e-na_sw-core")?.data?.via ?? [];
    const [, a, b] = via;
    expect(via).toHaveLength(4);
    expect((a?.x ?? 0) - (b?.x ?? 1)).toBe((a?.y ?? 0) - (b?.y ?? 0));
    expect(a?.x).not.toBe(b?.x);
  });

  it("zeichnet höhere Stockwerke über tieferen", () => {
    const z = (id: string) =>
      isoNodes(up.nodes).find((n) => n.id === id)?.zIndex ?? NaN;
    // Die Platte des EG liegt über den Etiketten des UG
    expect(z("z-eg")).toBeGreaterThan(z("core~label"));
    expect(z("na_pc")).toBeGreaterThan(z("z-na"));
  });
});

describe("I-7, I-8 isoNodes", () => {
  const node = (id: string, x: number, y: number, type = "device"): Node => ({
    id,
    type,
    position: { x, y },
    data: {},
  });

  it("sortiert nach x+y: näher am Betrachter liegt weiter oben, Zonen bleiben unberührt", () => {
    const out = isoNodes([
      { ...node("zone", 0, 0, "zone"), zIndex: -2000 },
      node("vorn", 300, 200),
      node("hinten", 0, 0),
    ]);
    const z = (id: string) => out.find((n) => n.id === id)?.zIndex ?? NaN;
    expect(z("zone")).toBe(-2000);
    expect(z("hinten")).toBeLessThan(z("vorn"));
    expect(z("vorn")).toBeGreaterThanOrEqual(0);
  });

  it("legt je Gerät einen nicht wählbaren Etikettknoten über alle Quader", () => {
    const out = isoNodes([node("a", 0, 0), node("b", 500, 500)]);
    const labels = out.filter((n) => n.type === "isoLabel");
    expect(labels.map((n) => n.id)).toEqual(["a~label", "b~label"]);
    const cubes = out.filter((n) => n.type === "device");
    for (const l of labels) {
      expect(l.selectable).toBe(false);
      expect(l.zIndex).toBeGreaterThan(
        Math.max(...cubes.map((c) => c.zIndex ?? 0)),
      );
    }
  });
});

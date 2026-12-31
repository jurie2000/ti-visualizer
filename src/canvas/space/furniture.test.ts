import { describe, expect, it } from "vitest";
import { loadCatalog, type Zone } from "../../schema";
import { NODE_SIZE } from "../../engine/plan/sizes";
import { DEVICE, shapeOf } from "./devices";
import { furnish } from "./furniture";

const room = (label: string, w = 400, h = 300): Zone => ({
  id: "r",
  kind: "raum",
  tone: "neutral",
  label,
  area: { x: 1000, y: 500, w, h },
});

describe("[R-14] Möbel nach Raumart (#464)", () => {
  it("richtet sich nach dem Namen, Technikräume bleiben leer", () => {
    const count = (label: string) => furnish(room(label), []).length;
    expect(count("Wartezimmer")).toBe(2);
    expect(count("Patientenzimmer 3")).toBe(2);
    expect(count("Büro")).toBe(1);
    expect(count("Serverraum")).toBe(0);
    const form = (label: string) => furnish(room(label), [])[0]?.form;
    expect(form("Notaufnahme")).toBe(form("Behandlung 1"));
    expect(form("Patientenaufnahme")).toBe(form("Anmeldung"));
  });

  it("entfällt in engen und vollen Räumen", () => {
    expect(furnish(room("Behandlung", 90, 90), [])).toEqual([]);
    const full = [1050, 1150, 1250, 1350].flatMap((x) =>
      [540, 620, 700, 760].map((y) => ({ x, y })),
    );
    expect(furnish(room("Behandlung"), full)).toEqual([]);
  });

  it("steht in jedem Preset im Raum und neben den Geräten", () => {
    let placed = 0;
    for (const { topology } of loadCatalog().presets) {
      const devices = topology.nodes.map(({ position: p }) => ({
        x: p.x + NODE_SIZE.width / 2,
        y: p.y + NODE_SIZE.height / 2,
      }));
      for (const z of topology.zones.filter((r) => r.kind === "raum"))
        for (const { form, x, y, turn } of furnish(z, devices)) {
          placed++;
          const shape = shapeOf(form()).rotateY(turn);
          shape.computeBoundingBox();
          const { min, max } = shape.boundingBox ?? {};
          if (!min || !max) throw new Error("Form ist leer");
          const { area } = z;
          expect(x + min.x).toBeGreaterThanOrEqual(-area.w / 2);
          expect(x + max.x).toBeLessThanOrEqual(area.w / 2);
          expect(y + min.z).toBeGreaterThanOrEqual(-area.h / 2);
          expect(y + max.z).toBeLessThanOrEqual(area.h / 2);
          const [cx, cy] = [area.x + area.w / 2 + x, area.y + area.h / 2 + y];
          for (const d of devices)
            expect(
              d.x + DEVICE.w / 2 <= cx + min.x ||
                d.x - DEVICE.w / 2 >= cx + max.x ||
                d.y + DEVICE.d / 2 <= cy + min.z ||
                d.y - DEVICE.d / 2 >= cy + max.z,
            ).toBe(true);
        }
    }
    expect(placed).toBeGreaterThan(5);
  });
});

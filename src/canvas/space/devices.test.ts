import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { loadCatalog } from "../../schema";
import { DEVICE, deviceShape } from "./devices";

const size = (icon: string) => {
  const shape = deviceShape(icon);
  shape.computeBoundingBox();
  const box = shape.boundingBox ?? new THREE.Box3();
  const { x, y, z } = box.getSize(new THREE.Vector3());
  return { x, y, z, bottom: box.min.y, shape };
};

describe("[R-3] Form der Geräte (#461)", () => {
  it("jedes Gerät des Katalogs steht auf dem Boden und bleibt im Maß", () => {
    for (const { id, icon } of loadCatalog().deviceTypes) {
      const { x, y, z, bottom, shape } = size(icon);
      expect(bottom, id).toBeGreaterThanOrEqual(-3);
      expect(Math.max(x / DEVICE.w, y / DEVICE.h), id).toBeLessThanOrEqual(1.1);
      expect(z, id).toBeLessThanOrEqual(DEVICE.d * 1.3);
      // Gehäuse und Abgesetztes
      expect(shape.groups, id).toHaveLength(2);
    }
  });

  it("Bildschirm, Schrank, Switch und Dienst sehen verschieden aus", () => {
    expect(size("server").y).toBeGreaterThan(size("sw").y * 2);
    expect(size("screen").x).toBeGreaterThan(size("server").x);
    expect(size("folder")).toMatchObject({ y: 34 });
  });
});

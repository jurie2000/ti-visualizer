import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { spaceOf } from "../../engine/plan/space";
import { loadCatalog, type Topology } from "../../schema";
import { emptyTopology } from "../../store";
import { labelsOf, placeLabels } from "./labels";

const topology: Topology = {
  ...emptyTopology(),
  zones: [
    {
      id: "eg",
      kind: "stockwerk",
      level: 0,
      label: "EG",
      tone: "neutral",
      area: { x: 0, y: 0, w: 1000, h: 500 },
    },
    {
      id: "raum",
      kind: "raum",
      label: "Technik",
      tone: "sage",
      area: { x: 0, y: 0, w: 400, h: 300 },
    },
  ],
  nodes: [
    { id: "pc", type: "pc", position: { x: 100, y: 100 }, fault: true },
    { id: "pc2", type: "pc", position: { x: 110, y: 100 }, fault: false },
  ],
};
const labels = (weight: (id: string) => number = () => 1) =>
  labelsOf(
    topology,
    loadCatalog(),
    spaceOf(topology.zones, 300),
    weight,
    true,
    () => undefined,
    new Map(),
  );
const camera = (x: number, z: number) => {
  const c = new THREE.PerspectiveCamera(28, 1.5, 20, 60_000);
  c.position.set(x, 2000, z);
  c.lookAt(500, 0, 250);
  c.updateMatrixWorld();
  return c;
};
/** jsdom misst nichts: Größe vorgeben, als Symbol schmal. */
const place = (c: THREE.Camera, selected?: string) => {
  const list = labels();
  const elements = new Map(
    list.map(({ id }) => {
      const el = document.createElement("button");
      if (id === selected) el.classList.add("is-selected");
      Object.defineProperty(el, "offsetWidth", {
        get: () => (el.classList.contains("is-brief") ? 4 : 120),
      });
      Object.defineProperty(el, "offsetHeight", { get: () => 20 });
      return [id, el];
    }),
  );
  placeLabels(list, elements, c, 1200, 800);
  return elements;
};
const box = (el: HTMLElement | undefined) => {
  const [l = 0, t = 0] = (el?.style.transform.match(/-?\d+/g) ?? []).map(
    Number,
  );
  return { l, t, r: l + (el?.offsetWidth ?? 0), b: t + 20 };
};

describe("[R-7] Namen in der 3D-Ansicht", () => {
  it("nennen Störungen und fehlen an Blassem", () => {
    expect(labels().find((l) => l.id === "pc")?.title).toMatch(/gestört$/);
    expect(labels((id) => (id === "pc" ? 1 : 0.2)).map((l) => l.id)).toEqual([
      "pc",
    ]);
  });

  it("überdecken sich nicht, Gewähltes geht vor", () => {
    const first = place(camera(500, 3000));
    expect(first.get("pc")?.className).toBe("");
    expect(first.get("pc2")?.className).toMatch(/is-brief/);
    const shown = [...first.values()]
      .filter((el) => !el.classList.contains("is-off"))
      .map(box);
    for (const [i, a] of shown.entries())
      for (const b of shown.slice(i + 1))
        expect(a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b).toBe(false);
    const picked = place(camera(500, 3000), "pc2");
    expect(picked.get("pc2")?.className).toBe("is-selected");
  });

  it("stehen bei Räumen an der hinteren Wand", () => {
    const room = labels().find((l) => l.id === "raum");
    const at = (c: THREE.Camera) => box(place(c, "raum").get("raum"));
    const screen = (v: THREE.Vector3 | undefined, c: THREE.Camera) =>
      Math.round(((v?.clone().project(c).x ?? 0) + 1) * 600 - 60);
    // anchors: obere, untere Wand
    const front = camera(200, 3000);
    const back = camera(200, -3000);
    expect(at(front).l).toBe(screen(room?.anchors[0], front));
    expect(at(back).l).toBe(screen(room?.anchors[1], back));
  });
});

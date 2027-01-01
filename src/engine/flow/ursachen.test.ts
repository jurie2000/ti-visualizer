import { describe, expect, it } from "vitest";
import { loadCatalog, type Topology } from "../../schema";
import { runChecks } from "../network/checks";
import { validateConnection, validateNewConnection } from "../network/rules";
import { availableActions } from "./actions";

const catalog = loadCatalog();
const preset = (id: string): Topology => {
  const t = catalog.presets.find((p) => p.id === id)?.topology;
  if (!t) throw new Error("Preset fehlt");
  return t;
};
const node = (t: Topology, id: string) => {
  const n = t.nodes.find((x) => x.id === id);
  if (!n) throw new Error(id);
  return n;
};
const kim = (t: Topology) =>
  availableActions(node(t, "pc1"), t, catalog).find(
    (a) => a.id === "kim-senden",
  );
const found = (t: Topology, id: string) =>
  runChecks(t, catalog).filter((f) => f.id === id);

const cloud = preset("mvz-cloud");
const lokal = {
  id: "e-lokal",
  ends: [
    { node: "pvs1", port: "host" },
    { node: "pc1", port: "soft" },
  ],
  fault: false,
} as const;

describe("Cloud-Software auf einem eigenen Rechner (P-38, #671)", () => {
  const mixed: Topology = {
    ...cloud,
    edges: [...cloud.edges, structuredClone(lokal) as never],
  };

  it("lässt sich nicht neu ziehen, Dateien damit bleiben gültig", () => {
    const args = [cloud, "pvs1", "host", "pc1", "soft", catalog] as const;
    expect(validateConnection(...args).ok).toBe(true);
    const r = validateNewConnection(...args);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/läuft in der Cloud/);
  });

  it("nennt beim Gerät und in „Sicherheit prüfen“ die Ursache", () => {
    expect(kim(cloud)?.enabled).toBe(true);
    expect(kim(mixed)?.disabledReason).toMatch(
      /läuft in der Cloud und zugleich/,
    );
    expect(found(mixed, "P-38")).toHaveLength(1);
    expect(found(cloud, "P-38")).toHaveLength(0);
  });
});

describe("Terminal ohne Zugang bei mehreren Zugängen (P-5, #671)", () => {
  const two: Topology = {
    ...cloud,
    nodes: [
      ...cloud.nodes.map((n) =>
        n.id === "kt1" ? { ...n, config: { workplace: "AP-1" } } : n,
      ),
      {
        id: "kon9",
        type: "kon",
        position: { x: 5000, y: 5000 },
        fault: false,
      },
    ],
  };

  it("nennt das Terminal und „Pairing mit“ statt nur „nicht erreichbar“", () => {
    expect(kim(two)?.disabledReason).toMatch(/gekoppelt.*Pairing mit/);
    expect(found(two, "P-5").map((f) => f.nodes)).toEqual([["kt1"]]);
  });
});

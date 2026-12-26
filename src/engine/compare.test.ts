import { describe, expect, it } from "vitest";
import { loadCatalog, type Topology } from "../schema";
import { compareAction } from "./compare";
import { exampleTopology, exampleTypes } from "./examples";

const catalog = loadCatalog();
const preset = (id: string): Topology => {
  const p = catalog.presets.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p.topology;
};
const compare = (
  id: string,
  t: Topology,
  mode: "simple" | "advanced" = "simple",
) => {
  const action = catalog.actions.find((a) => a.id === id);
  const example = catalog.examples.find((x) => x.actions.includes(id));
  if (!action || !example) throw new Error(id);
  const c = compareAction(action, example, t, catalog, mode);
  return {
    ...c,
    types: [...c.missingTypes],
    wires: [...c.missingConnections].map((i) =>
      c.example.connections[i]?.join("–"),
    ),
  };
};
const without = (t: Topology, type: string): Topology => {
  const gone = t.nodes.filter((n) => n.type === type).map((n) => n.id);
  return {
    ...t,
    nodes: t.nodes.filter((n) => !gone.includes(n.id)),
    edges: t.edges.filter((e) => !e.ends.some((x) => gone.includes(x.node))),
  };
};
// „eGK offline einlesen“ startet auch ohne Primärsystem, dann gibt es nichts abzugleichen
const actions = catalog.examples.flatMap((x) =>
  x.actions
    .filter((id) => id !== "mkt-egk-offline-einlesen")
    .map((id) => [id, x] as const),
);

describe("Abgleich mit dem eigenen Aufbau (#504)", () => {
  it("erfüllter Aufbau: nichts fehlt, der Auslöser ist genannt", () => {
    const c = compare("kim-senden", preset("praxis"));
    expect(c.state?.enabled).toBe(true);
    expect(c.trigger?.type).toBe("pc");
    expect([...c.types, ...c.wires]).toEqual([]);
  });

  it.each([
    ["praxis", "vpn"],
    ["krankenhaus", "gateway"],
    ["kim-hebamme-krankenhaus", "gateway"],
    ["pflege-mobil", "gateway"],
    ["mvz-cloud", "gateway"],
  ])("%s ohne VZD: nur der VZD und seine Verbindung fehlen", (id, zugang) => {
    const c = compare("kim-senden", without(preset(id), "vzd"));
    expect(c.types).toEqual(["vzd"]);
    expect(c.wires).toEqual(["zentral–vzd"]);
    expect(exampleTypes(c.example)).toContain(zugang);
    expect(c.reasonFor({ service: "vzd" })).toMatch(/fehlt in der Topologie/);
    expect(c.reasonFor({ service: "kim" })).toBeUndefined();
    expect(c.reasonFor({ present: "kimcm" })).toBeUndefined();
  });

  // Das mobile Kartenterminal startet auch ohne Kabel zum Primärsystem
  it.each(actions.filter(([id]) => id !== "mkt-daten-uebergeben"))(
    "%s: findet genau die fehlende Verbindung",
    (id, x) => {
      const full = exampleTopology(x, catalog);
      x.connections.forEach(([a, b]) => {
        const edges = full.edges.filter((e) => e.id !== `${a}-${b}`);
        const c = compare(id, { ...full, edges });
        expect(c.types, `${a}–${b}`).toEqual([]);
        expect(c.wires, `${a}–${b}`).toEqual([`${a}–${b}`]);
      });
    },
  );

  it.each(actions)("%s: findet genau das fehlende Gerät", (id, x) => {
    const full = exampleTopology(x, catalog);
    for (const type of exampleTypes(x))
      expect(compare(id, without(full, type)).types, type).toEqual([type]);
  });
});

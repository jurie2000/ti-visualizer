import { describe, expect, it } from "vitest";
import { loadCatalog, type Example, type Topology } from "../../schema";
import { availableActions } from "./actions";
import { exampleTopology, withGateway } from "./examples";
import { validateConnection } from "../network/rules";
import { bindFlow } from "./bindFlow";

const catalog = loadCatalog();
const cases = catalog.examples.flatMap((x) =>
  x.actions.map((id) => [id, x] as const),
);

/** Was andere Aktionen hinterlassen: Token des Tages, KIM-Nachricht und abgeholtes Rezept eines fremden Systems. */
const afterOthers = (t: Topology): Topology => ({
  ...t,
  tokens: {
    zeta: t.simDate,
    popp: t.nodes.flatMap((n) =>
      (n.cards ?? []).flatMap((c) => (c.kind === "egk" && c.id ? [c.id] : [])),
    ),
    kim: ["fremd"],
    mails: t.nodes.flatMap((n) =>
      n.type === "avs"
        ? [{ from: "fremd", to: n.id, rezept: true, fetched: true }]
        : [],
    ),
  },
  nodes: [
    ...t.nodes,
    { id: "fremd", type: "kis", position: { x: 0, y: 0 }, fault: false },
  ],
});

/** `undefined`, wenn die Aktion startet und ihr Ablauf ohne Problem durchläuft, sonst der Grund. */
function problem(id: string, topology: Topology): string | undefined {
  const t = afterOthers(topology);
  let why = "wird nirgends angeboten";
  for (const node of t.nodes.filter((n) => n.id !== "fremd")) {
    const state = availableActions(node, t, catalog).find((a) => a.id === id);
    if (!state) continue;
    const flow = catalog.flows.find(
      (f) => f.id === catalog.actions.find((a) => a.id === id)?.flow,
    );
    if (!state.enabled || !flow) {
      why = state.disabledReason ?? "gesperrt";
      continue;
    }
    const step = bindFlow(flow, node, t, catalog, state.terminal).find(
      (s) => s.problem,
    );
    if (!step) return undefined;
    why = `Schritt „${step.label}“: ${step.problem?.kind ?? ""}`;
  }
  return why;
}

describe("Beispielaufbauten im Lexikon (#507)", () => {
  it("jede Aktion hat genau einen Beispielaufbau", () => {
    expect(cases.map(([id]) => id).sort()).toEqual(
      catalog.actions.map((a) => a.id).sort(),
    );
  });

  it.each(cases)("%s läuft im Beispielaufbau", (id, x) => {
    expect(problem(id, exampleTopology(x, catalog))).toBeUndefined();
  });

  it.each(cases)("[#504] %s läuft auch mit TI-Gateway", (id, x) => {
    expect(
      problem(id, exampleTopology(withGateway(x), catalog)),
    ).toBeUndefined();
  });

  it.each(cases)("%s: jede Verbindung ist erlaubt und nötig", (id, x) => {
    const without = (i: number): Example => ({
      ...x,
      connections: x.connections.filter((_, j) => j !== i),
    });
    x.connections.forEach(([a, b], i) => {
      const rest = exampleTopology(without(i), catalog);
      const full = exampleTopology(x, catalog);
      expect(full.edges, `${a}–${b}`).toHaveLength(x.connections.length);
      expect(
        validateConnection(
          { ...full, edges: full.edges.filter((e) => e.id !== `${a}-${b}`) },
          a,
          undefined,
          b,
          undefined,
          catalog,
        ).ok,
        `${a}–${b} erlaubt`,
      ).toBe(true);
      expect(problem(id, rest), `ohne ${a}–${b}`).toBeDefined();
    });
  });
});

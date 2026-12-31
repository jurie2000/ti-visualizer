import { ReactFlowProvider } from "@xyflow/react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runChecks } from "../engine/network/checks";
import { loadCatalog, type Topology } from "../schema";
import { useOpen, useTopology, useUi } from "../store";
import { SecurityPanel } from "./SecurityPanel";

const catalog = loadCatalog();
const praxis = catalog.presets.find((p) => p.id === "praxis")?.topology;
if (!praxis) throw new Error("Preset praxis fehlt");

const show = (t: Topology) => {
  useTopology.getState().replace(t);
  return render(
    <ReactFlowProvider>
      <SecurityPanel onShow={vi.fn()} />
    </ReactFlowProvider>,
  );
};
const withNodeFault = (...ids: string[]): Topology => ({
  ...praxis,
  nodes: praxis.nodes.map((n) =>
    ids.includes(n.id) ? { ...n, fault: true } : n,
  ),
});
const withEdgeFault = (id: string): Topology => ({
  ...praxis,
  edges: praxis.edges.map((e) => (e.id === id ? { ...e, fault: true } : e)),
});
const row = (name: RegExp) => {
  const hit = screen.getAllByRole("button", { name })[0];
  if (!hit) throw new Error("Befund fehlt");
  return hit;
};

beforeEach(() => {
  useOpen.setState({ imported: undefined });
  useUi.setState({ selection: undefined, marked: [] });
});

describe("SecurityPanel (#563)", () => {
  it("[P-1] aufgeklappter Befund zeigt Erklärung und Quelle und hebt das Gerät hervor", async () => {
    show(withNodeFault("kon1"));
    const hit = row(/ausgefallen.*Fehler · Konnektor/);
    expect(hit).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(/^Editorregel/)).toBeNull();
    await userEvent.click(hit);
    expect(useUi.getState().marked).toEqual(["kon1"]);
    expect(screen.getByText("Editorregel ohne externe Quelle")).toBeVisible();
    await userEvent.click(hit);
    expect(useUi.getState().marked).toEqual([]);
  });

  it("[P-2] Verbindungsbefund hebt beide Enden hervor", async () => {
    const e = praxis.edges[0];
    if (!e) throw new Error("Preset ohne Kante");
    show(withEdgeFault(e.id));
    await userEvent.click(row(/unterbrochen/));
    expect(useUi.getState().marked).toEqual(e.ends.map((x) => x.node));
  });

  it("beim Schließen der Karte endet die Hervorhebung", async () => {
    const { unmount } = show(withNodeFault("kon1"));
    await userEvent.click(row(/ausgefallen/));
    unmount();
    expect(useUi.getState().marked).toEqual([]);
  });

  it("nennt oben die Anzahl je Schwere", () => {
    const t = withNodeFault("kon1");
    show(t);
    const n = runChecks(t, catalog).filter(
      (f) => f.severity === "Fehler",
    ).length;
    expect(
      within(
        screen.getByRole("list", { name: "Anzahl der Befunde" }),
      ).getByText(`${String(n)} Fehler`),
    ).toBeVisible();
  });

  it("[P-1] jede simulierte Geräte-Störung wird gefunden", () => {
    for (const n of praxis.nodes) {
      const hit = runChecks(withNodeFault(n.id), catalog).find(
        (f) => f.id === "P-1" && f.nodes.includes(n.id),
      );
      expect(hit, n.id).toBeDefined();
    }
  });

  it("[P-2] jede simulierte Verbindungs-Störung wird gefunden", () => {
    for (const e of praxis.edges) {
      const hit = runChecks(withEdgeFault(e.id), catalog).find(
        (f) => f.id === "P-2" && f.edges.includes(e.id),
      );
      expect(hit, e.id).toBeDefined();
    }
  });

  it("zeigt Importbefunde", () => {
    act(() => {
      useOpen.setState({
        imported: {
          fileName: "alt.tiv.json",
          list: [
            { severity: "Warnung", code: "karte", message: "Karte entfernt" },
          ],
        },
      });
    });
    show(praxis);
    expect(screen.getByText(/Karte entfernt/)).toBeVisible();
  });

  it("bestätigt kurz, wenn es keine Befunde gibt", () => {
    show({ ...praxis, nodes: [], edges: [] });
    expect(screen.getByText("Keine Befunde")).toBeVisible();
  });

  it("[#333] nennt bei belegten Regeln die Quelle", async () => {
    show({
      ...praxis,
      nodes: praxis.nodes.map((n) => ({
        ...n,
        cards: n.cards?.map((c) => ({ ...c, unlocked: false })),
      })),
    });
    const hit = runChecks(useTopology.getState().topology, catalog).find(
      (f) => f.id === "P-22",
    );
    await userEvent.click(row(new RegExp(hit?.name ?? "")));
    expect(screen.getByText(/^Quelle:/)).toBeVisible();
  });
});

import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { IDLE } from "../engine/flow/player";
import {
  emptyTopology,
  openTopology,
  resolveGuard,
  startTutorial,
  useCatalog,
  useOpen,
  useSettings,
  useSim,
  useTopology,
  useUi,
} from "../store";
import { GuideCard } from "./GuideCard";

const { presets } = useCatalog.getState().catalog;
const open = (id: string) => {
  const p = presets.find((x) => x.id === id);
  if (!p) throw new Error(`Preset ${id} fehlt`);
  openTopology(p.topology, id);
};
const karte = () => screen.queryByRole("region", { name: "Begleitkarte" });

beforeEach(() => {
  useTopology.getState().reset(emptyTopology());
  useSim.setState({ sim: IDLE, steps: [], name: "" });
  useSettings.setState({ mode: "simple" });
  useOpen.setState({ guard: undefined });
  open("praxis");
  useUi.getState().setGuideView("open");
});

describe("Begleitkarte (#363)", () => {
  it("zeigt Mittelpunkt, Aufgaben und Fehler", () => {
    render(<GuideCard />);
    for (const name of ["Im Mittelpunkt", "Ausprobieren", "Fehler zeigen"])
      expect(screen.getByRole("heading", { name })).toBeVisible();
    expect(screen.getByText(/0 von 4 erledigt/)).toBeVisible();
  });

  it("erscheint nicht ohne Begleitdaten, bei leerem Start und beim Tutorial", () => {
    render(<GuideCard />);
    expect(karte()).toBeVisible();
    act(() => {
      openTopology(emptyTopology());
    });
    expect(karte()).toBeNull();
    act(() => {
      openTopology(emptyTopology(), "ohne-begleitdaten");
    });
    expect(karte()).toBeNull();
    act(() => {
      open("praxis");
    });
    // Eingeklappt neben dem Logo (M-15)
    const mini = () =>
      screen.queryByRole("button", { name: /^Begleitkarte ·/ });
    expect(karte()).toBeNull();
    expect(mini()).toBeVisible();
    act(startTutorial);
    expect(mini()).toBeNull();
  });

  it("hakt eine Sperre ab und behält den Haken, wenn die Karte wieder steckt", () => {
    render(<GuideCard />);
    const vorher = useTopology.getState().topology;
    act(() => {
      useTopology.getState().unplugCard("kt1", "hba");
    });
    expect(screen.getByText(/1 von 4 erledigt/)).toBeVisible();
    act(() => {
      useTopology.getState().replace(vorher);
    });
    expect(screen.getByText(/1 von 4 erledigt/)).toBeVisible();
  });

  it("hakt eine ohne Problem abgespielte Aktion ab", () => {
    render(<GuideCard />);
    act(() => {
      useSim.setState({
        name: "E-Rezept ausstellen",
        steps: [{ label: "", text: "", nodes: [], edges: [] }],
        sim: { status: "done", step: 0, tempo: 1 },
      });
    });
    expect(screen.getByText(/1 von 4 erledigt/)).toBeVisible();
  });

  it("„Geräte zeigen“ wählt nur vorhandene Geräte", async () => {
    const user = userEvent.setup();
    render(<GuideCard />);
    act(() => {
      useTopology.getState().removeNode("erp1");
    });
    await user.click(screen.getByRole("button", { name: "Geräte zeigen" }));
    expect(useUi.getState().selection).toEqual({
      kind: "multi",
      ids: ["pc1", "kt1", "kon1"],
    });
  });

  it("„Neu beginnen“ fragt bei ungespeichertem Stand und setzt dann zurück", async () => {
    const user = userEvent.setup();
    render(<GuideCard />);
    act(() => {
      useTopology.getState().unplugCard("kt1", "hba");
    });
    await user.click(screen.getByRole("button", { name: "Neu beginnen" }));
    expect(useOpen.getState().guard).toBeDefined();
    expect(screen.getByText(/1 von 4 erledigt/)).toBeVisible();
    await act(() => resolveGuard("discard"));
    expect(screen.getByText(/0 von 4 erledigt/)).toBeVisible();
    expect(
      useTopology.getState().topology.nodes.find((n) => n.id === "kt1")?.cards,
    ).toHaveLength(2);
  });

  it("klappt ein und auf, der Fokus wandert mit", async () => {
    const user = userEvent.setup();
    render(<GuideCard />);
    await user.click(
      screen.getByRole("button", { name: "Begleitkarte einklappen" }),
    );
    const mini = screen.getByRole("button", {
      name: /^Begleitkarte · 0 von 4/,
    });
    expect(mini).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(
      screen.getByRole("button", { name: "Begleitkarte einklappen" }),
    ).toHaveFocus();
  });

  it("zählt geschlossen weiter und lässt sich wieder öffnen", async () => {
    const user = userEvent.setup();
    render(<GuideCard />);
    await user.click(
      screen.getByRole("button", { name: "Begleitkarte schließen" }),
    );
    expect(karte()).toBeNull();
    act(() => {
      useTopology.getState().unplugCard("kt1", "hba");
    });
    act(() => {
      useUi.getState().setGuideView("open");
    });
    expect(screen.getByText(/1 von 4 erledigt/)).toBeVisible();
  });
});

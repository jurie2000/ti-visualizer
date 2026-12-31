import { ReactFlowProvider } from "@xyflow/react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { APOTHEKEN_ZONE } from "../engine/flow/tutorialChecks";
import { IDLE } from "../engine/flow/player";
import {
  emptyTopology,
  openTopology,
  startTutorial,
  useCatalog,
  useOpen,
  useSettings,
  useSim,
  useTopology,
  useUi,
} from "../store";
import { TutorialCard } from "./TutorialCard";

const { steps, personas } = useCatalog.getState().catalog.tutorial;
const progress = () => useSettings.getState().tutorialProgress;
const card = (
  <ReactFlowProvider>
    <TutorialCard />
  </ReactFlowProvider>
);
const apoZones = () =>
  useTopology
    .getState()
    .topology.zones.filter((z) => z.label === APOTHEKEN_ZONE);

beforeEach(() => {
  useTopology.getState().reset(emptyTopology());
  useSim.setState({ sim: IDLE, steps: [], name: "" });
  useSettings.setState({ tutorialProgress: 0 });
  useUi.getState().setTutorial(true);
});

describe("FR-20 Tutorial-Karte", () => {
  it("zeigt Schritt x von y und die Persona mit Alt-Text", () => {
    render(card);
    expect(
      screen.getByText(new RegExp(`Teil 1.* 1/${String(steps.length)}`)),
    ).toBeInTheDocument();
    const persona = personas.find((p) => p.id === steps[0]?.persona);
    expect(
      screen.getByRole("img", { name: persona?.alt ?? "" }),
    ).toBeInTheDocument();
  });

  it("zeigt Katalogtext nur als Text, nie als HTML", () => {
    const text = useCatalog.getState().catalog.tutorial;
    useCatalog.setState({
      catalog: {
        ...useCatalog.getState().catalog,
        tutorial: {
          ...text,
          steps: text.steps.map((s) => ({ ...s, text: "<b>fett</b>" })),
        },
      },
    });
    render(card);
    expect(screen.getByText("<b>fett</b>")).toBeInTheDocument();
    expect(document.querySelector(".tiv-tutorial b")).toBeNull();
    useCatalog.setState({
      catalog: { ...useCatalog.getState().catalog, tutorial: text },
    });
  });

  it("geht vor und zurück, speichert den Fortschritt, Zurück am Anfang gesperrt", async () => {
    const user = userEvent.setup();
    render(card);
    const back = screen.getByRole("button", { name: "Zurück" });
    expect(back).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Weiter" }));
    expect(progress()).toBe(1);
    expect(
      screen.getByRole("heading", { name: steps[1]?.title ?? "" }),
    ).toBeVisible();
    await user.click(back);
    expect(progress()).toBe(0);
  });

  it("meldet die Aufgabe als erledigt, sobald die Topologie passt", () => {
    useSettings.setState({ tutorialProgress: 1 });
    render(card);
    expect(screen.getByText("Aufgabe:")).toBeInTheDocument();
    act(() => {
      const t = useTopology.getState();
      const pc = t.addNode("pc", { x: 0, y: 0 });
      const pvs = t.addNode("pvs", { x: 0, y: 200 });
      if (pc.ok && pc.id && pvs.ok && pvs.id) t.connect(pvs.id, pc.id);
    });
    expect(screen.getByText("Erledigt:")).toBeInTheDocument();
  });

  it("sperrt Weiter, bis die Aufgabe erledigt ist (#160)", async () => {
    const user = userEvent.setup();
    useSettings.setState({ tutorialProgress: 1 });
    render(card);
    const weiter = screen.getByRole("button", { name: "Weiter" });
    expect(weiter).toBeDisabled();
    await user.click(weiter);
    expect(progress()).toBe(1);
    act(() => {
      const t = useTopology.getState();
      const pc = t.addNode("pc", { x: 0, y: 0 });
      const pvs = t.addNode("pvs", { x: 0, y: 200 });
      if (pc.ok && pc.id && pvs.ok && pvs.id) t.connect(pvs.id, pc.id);
    });
    expect(weiter).toBeEnabled();
  });

  it("legt für Teil 2 genau einmal den Bereich der Apotheke an", () => {
    useSettings.setState({
      tutorialProgress: steps.findIndex((s) => s.part === "apotheke"),
    });
    const { rerender } = render(card);
    expect(apoZones()).toHaveLength(1);
    rerender(card);
    expect(apoZones()).toHaveLength(1);
  });

  it("beendet am letzten Schritt: Karte weg, Fortschritt zurück auf Anfang", async () => {
    const user = userEvent.setup();
    useSettings.setState({ tutorialProgress: steps.length - 1 });
    render(card);
    await user.click(screen.getByRole("button", { name: "Tutorial beenden" }));
    expect(useUi.getState().tutorial).toBe(false);
    expect(progress()).toBe(0);
  });

  it("klappt ein und wieder auf, ohne den Fortschritt zu ändern", async () => {
    const user = userEvent.setup();
    useSettings.setState({ tutorialProgress: 2 });
    render(card);
    await user.click(
      screen.getByRole("button", { name: "Tutorial einklappen" }),
    );
    expect(screen.queryByRole("region", { name: "Tutorial" })).toBeNull();
    expect(screen.getByRole("button", { name: /Schritt 3 von/ })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: /Schritt 3 von/ }));
    expect(screen.getByRole("region", { name: "Tutorial" })).toBeVisible();
    expect(progress()).toBe(2);
  });

  it(
    "schrumpft ohne Maus auf die Aufgabe und zeigt alles bei Hover",
    { timeout: 8000 },
    async () => {
      const user = userEvent.setup();
      const i = steps.findIndex((s) => s.task && s.text);
      const step = steps[i];
      useSettings.setState({ tutorialProgress: i });
      render(card);
      const karte = screen.getByRole("region", { name: "Tutorial" });
      expect(screen.getByText(step?.text ?? "").closest("[inert]")).toBeNull();
      await user.hover(karte);
      await user.unhover(karte);
      const text = screen.getByText(step?.text ?? "");
      await waitFor(
        () => {
          expect(text.closest("[inert]")).not.toBeNull();
        },
        { timeout: 4000 },
      );
      expect(screen.getByText(step?.task ?? "").closest("[inert]")).toBeNull();
      await user.hover(karte);
      expect(text.closest("[inert]")).toBeNull();
    },
  );

  it("Schließen behält den Fortschritt", async () => {
    const user = userEvent.setup();
    useSettings.setState({ tutorialProgress: 4 });
    render(card);
    await user.click(
      screen.getByRole("button", { name: "Tutorial schließen" }),
    );
    expect(useUi.getState().tutorial).toBe(false);
    expect(progress()).toBe(4);
  });

  it("merkt eine bis zum Ende gespielte Aktion, nicht eine mit Problem", () => {
    render(card);
    const action = useCatalog.getState().catalog.actions[0];
    if (!action) throw new Error("keine Aktion");
    const done = { status: "done", step: 0, tempo: 1 } as const;
    act(() => {
      useSim.setState({
        name: action.name,
        steps: [
          {
            label: "",
            text: "",
            nodes: [],
            edges: [],
            problem: { kind: "fehlt" },
          },
        ],
        sim: done,
      });
    });
    expect(useUi.getState().played).toEqual([]);
    act(() => {
      useSim.setState({ sim: IDLE });
      useSim.setState({
        steps: [{ label: "", text: "", nodes: [], edges: [] }],
        sim: done,
      });
    });
    expect(useUi.getState().played).toEqual([action.id]);
  });

  it("Tutorial starten: leere Fläche, Modus unverändert (#551), Schritt 1; ein anderes Öffnen beendet es", () => {
    useSettings.setState({ tutorialProgress: 7, mode: "simple" });
    useUi.getState().setTutorial(false);
    startTutorial();
    expect(useOpen.getState().guard).toBeUndefined();
    expect(useSettings.getState().mode).toBe("simple");
    expect(progress()).toBe(0);
    expect(useUi.getState().tutorial).toBe(true);
    useSettings.setState({ tutorialProgress: 3 });
    openTopology(emptyTopology());
    expect(useUi.getState().tutorial).toBe(false);
    expect(progress()).toBe(3);
  });
});

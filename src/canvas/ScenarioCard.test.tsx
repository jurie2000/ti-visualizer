import { ReactFlowProvider } from "@xyflow/react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadCatalog, type Chapter } from "../schema";
import {
  simLocked,
  useScenario,
  useSettings,
  useSim,
  useTopology,
  useUi,
} from "../store";
import { ToastProvider } from "../ui/Toast";
import { ScenarioCard } from "./ScenarioCard";
import { SimPlayer } from "./SimPlayer";

const chapters: Chapter[] = [
  { id: "1", kind: "zufuss", text: "Eine Patientin kommt." },
  { id: "2", kind: "aktion", node: "pc1", action: "vsdm-pruefen", along: true },
  { id: "3", kind: "heimweg" },
];
const mvz = loadCatalog().presets.find((p) => p.id === "mvz-cloud")?.topology;
const setup = (list: Chapter[] = chapters) => {
  if (!mvz) throw new Error("mvz-cloud");
  useTopology.getState().reset({
    ...mvz,
    scenarios: [{ id: "s", name: "Sprechstunde", chapters: list }],
  });
  useScenario.setState({ open: true, id: undefined, run: undefined });
  render(
    <ToastProvider>
      <ReactFlowProvider>
        <ScenarioCard />
        <SimPlayer />
      </ReactFlowProvider>
    </ToastProvider>,
  );
};
const card = () => within(screen.getByRole("region", { name: "Szenario" }));
const press = (name: string | RegExp) => {
  fireEvent.click(card().getByRole("button", { name }));
};
const wait = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const run = () => useScenario.getState().run;
const stored = () => useTopology.getState().topology.scenarios;

beforeEach(() => {
  vi.useFakeTimers();
  useSettings.setState({ mode: "advanced" });
  useUi.setState({ selection: undefined });
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(() => {
  act(() => {
    useScenario.getState().setOpen(false);
  });
  vi.useRealTimers();
});

describe("[S-2] Szenario abspielen", () => {
  it("führt durch alle Kapitel, die Aktion läuft im Player", () => {
    setup();
    press("Abspielen");
    expect(card().getByText("Eine Patientin kommt.")).toBeInTheDocument();
    wait(5600);
    expect(run()).toMatchObject({ at: 1, phase: "weg" });
    wait(5600);
    expect(run()).toMatchObject({ at: 1, phase: "aktion" });
    expect(useSim.getState().name).toBe("VSDM-Prüfung anstoßen");
    for (let i = 0; i < 20 && run()?.at === 1; i++) wait(4100);
    expect(run()).toMatchObject({ at: 2, phase: "weg" });
    wait(5600);
    expect(card().getByText("Szenario beendet")).toBeInTheDocument();
    press("Nochmal");
    expect(run()).toMatchObject({ at: 0, phase: "weg" });
  });

  it("hält Weg und Ablauf an und setzt sie fort", () => {
    setup();
    press("Abspielen");
    wait(3000);
    press("Pause");
    wait(20_000);
    expect(run()).toMatchObject({ at: 0, phase: "weg" });
    press("Weiter");
    wait(2600);
    expect(run()?.at).toBe(1);
    wait(5600);
    press("Pause");
    expect(useSim.getState().sim.status).toBe("paused");
    press("Weiter");
    expect(useSim.getState().sim.status).toBe("running");
  });

  it("springt zu einem Kapitel, überspringt und beendet", () => {
    setup();
    press(/VSDM-Prüfung/);
    expect(run()?.at).toBe(1);
    wait(5600);
    press("Nächstes");
    expect(run()?.at).toBe(2);
    expect(simLocked(useSim.getState().sim)).toBe(false);
    press("Beenden");
    expect(run()).toBeUndefined();
    press("Abspielen");
    press("Szenario schließen");
    expect(run()).toBeUndefined();
    expect(screen.queryByRole("region", { name: "Szenario" })).toBeNull();
  });

  it("[S-5] ein Wechsel nach Einfach schließt es", () => {
    setup();
    press("Abspielen");
    act(() => {
      useSettings.setState({ mode: "simple" });
    });
    expect(useScenario.getState()).toMatchObject({
      open: false,
      run: undefined,
    });
  });
});

describe("[S-6] Hubschrauber (#568)", () => {
  const arrival: Chapter[] = [{ id: "h", kind: "hubschrauber" }];
  const helicopter = () => card().getByRole("button", { name: "Hubschrauber" });

  it("ist ohne Klinik gesperrt und nennt den Grund, beim Abspielen hält es an", () => {
    setup(arrival);
    press("Bearbeiten");
    expect(helicopter()).toBeDisabled();
    expect(helicopter()).toHaveAccessibleDescription(/große Klinik/);
    press("Fertig");
    press("Abspielen");
    wait(100);
    expect(run()).toMatchObject({ at: 0, phase: "halt" });
    expect(card().getByText(/große Klinik/)).toBeInTheDocument();
  });

  it("lässt sich mit Klinik hinzufügen und abspielen", () => {
    setup([]);
    const klinikum = loadCatalog().presets.find((p) => p.id === "klinikum");
    act(() => {
      if (klinikum)
        useTopology.getState().reset({
          ...klinikum.topology,
          scenarios: [{ id: "s", name: "Flug", chapters: [] }],
        });
    });
    press("Bearbeiten");
    press("Hubschrauber");
    expect(stored()?.[0]?.chapters[0]?.kind).toBe("hubschrauber");
    press("Fertig");
    press("Abspielen");
    wait(14_000);
    expect(run()).toMatchObject({ at: 0, phase: "weg" });
    wait(1100);
    expect(run()).toMatchObject({ at: 0, phase: "ende" });
  });
});

describe("[S-3] Szenario hält mit Grund an", () => {
  it("bei fehlendem Gerät, danach geht es weiter", () => {
    setup([
      { id: "1", kind: "aktion", node: "weg", action: "vsdm-pruefen" },
      { id: "2", kind: "heimweg" },
    ]);
    press("Abspielen");
    wait(5600);
    expect(
      card().getByText("Angehalten: Das Gerät dieses Kapitels fehlt."),
    ).toBeInTheDocument();
    press("Wiederholen");
    expect(run()).toMatchObject({ at: 0, phase: "weg" });
    press("Nächstes");
    expect(run()?.at).toBe(1);
  });

  it("wenn die Aktion durch eine Störung nicht möglich ist", () => {
    setup();
    const dienst = mvz?.nodes.find((n) => n.type === "vsdm");
    act(() => {
      useTopology.getState().toggleFault(dienst?.id ?? "");
    });
    press(/VSDM-Prüfung/);
    wait(5600);
    expect(card().getByText(/Angehalten: .*ausgefallen/)).toBeInTheDocument();
    expect(useSim.getState().sim.status).toBe("idle");
  });

  it("wenn ein Schritt nicht weiterkommt, der Player bleibt dort stehen", () => {
    setup();
    press(/VSDM-Prüfung/);
    wait(5600);
    act(() => {
      useSim.setState(({ steps }) => ({
        steps: steps.map((s, i) =>
          i === 1 ? { ...s, problem: { kind: "kein-weg" as const } } : s,
        ),
      }));
    });
    wait(4100);
    expect(run()?.phase).toBe("halt");
    expect(card().getByText(/Angehalten: .*keinen Weg/)).toBeInTheDocument();
    expect(useSim.getState().sim).toMatchObject({ status: "paused", step: 1 });
  });

  it.each([
    ["abgebrochen", "cancel"],
    ["geschlossen", "close"],
  ] as const)("wenn der Ablauf %s wird", (text, how) => {
    setup();
    press(/VSDM-Prüfung/);
    wait(5600);
    act(() => {
      if (how === "close") useSim.getState().close();
      else useSim.getState().send("cancel");
    });
    expect(card().getByText(new RegExp(text))).toBeInTheDocument();
  });
});

describe("[S-4] Szenario-Editor", () => {
  it("legt ein Szenario mit Ankunft und Aktion an und löscht es", () => {
    setup();
    press("Neu");
    const name = card().getByLabelText("Name");
    fireEvent.change(name, { target: { value: "Rezept" } });
    fireEvent.blur(name);
    press("Zu Fuß");
    const text = card().getByLabelText("Was passiert?");
    fireEvent.change(text, { target: { value: "Sie kommt." } });
    fireEvent.blur(text);
    // Auf der Fläche gewählt
    act(() => {
      useUi.getState().select({ kind: "node", id: "pc1" });
    });
    fireEvent.change(card().getByLabelText("Aktion"), {
      target: { value: "erezept-ausstellen" },
    });
    press("Aktion hinzufügen");
    fireEvent.click(card().getByLabelText("Patient geht mit"));
    expect(stored()?.[1]).toMatchObject({
      name: "Rezept",
      chapters: [
        { kind: "zufuss", text: "Sie kommt." },
        {
          kind: "aktion",
          node: "pc1",
          action: "erezept-ausstellen",
          along: false,
        },
      ],
    });
    press("Löschen");
    expect(stored()).toHaveLength(1);
    act(() => {
      useTopology.getState().undo();
    });
    expect(stored()).toHaveLength(2);
    fireEvent.change(card().getByLabelText("Szenario wählen"), {
      target: { value: stored()?.[1]?.id },
    });
    expect(card().getByText("E-Rezept ausstellen")).toBeInTheDocument();
  });

  it("ordnet Kapitel um, entfernt sie und fügt hinter dem geöffneten ein", () => {
    setup();
    press("Bearbeiten");
    press("Weg nach Hause nach oben");
    press("VSDM-Prüfung anstoßen entfernen");
    press(/^1.*Ankunft zu Fuß$|^Ankunft zu Fuß$/);
    press("Rettungswagen");
    expect(stored()?.[0]?.chapters.map((c) => c.kind)).toEqual([
      "zufuss",
      "rettungswagen",
      "heimweg",
    ]);
    press("Ankunft zu Fuß nach unten");
    expect(stored()?.[0]?.chapters[0]?.kind).toBe("rettungswagen");
    press("Fertig");
    expect(
      card().getByRole("button", { name: "Abspielen" }),
    ).toBeInTheDocument();
  });

  it("nennt den Grund einer zurzeit nicht möglichen Aktion", () => {
    setup([]);
    expect(card().getByText(/noch keine Kapitel/)).toBeInTheDocument();
    press("Bearbeiten");
    fireEvent.change(card().getByLabelText("Arbeitsplatz"), {
      target: { value: "pc1" },
    });
    fireEvent.change(card().getByLabelText("Aktion"), {
      target: { value: "kim-abholen" },
    });
    const option = card()
      .getAllByRole<HTMLOptionElement>("option")
      .find((o) => o.text.includes("nicht möglich"));
    fireEvent.change(card().getByLabelText("Aktion"), {
      target: { value: option?.value },
    });
    expect(card().getByText(/hält hier an/)).toBeInTheDocument();
  });

  it("[S-1] begrenzt die Zahl der Szenarien und Kapitel", () => {
    setup();
    const { saveScenario, removeScenario } = useTopology.getState();
    const many = Array.from({ length: 31 }, (_, i): Chapter => ({
      id: String(i),
      kind: "zufuss",
    }));
    expect(saveScenario({ id: "x", name: "X", chapters: many }).ok).toBe(false);
    act(() => {
      for (let i = 0; i < 19; i++)
        saveScenario({ id: `x${String(i)}`, name: " ", chapters: [] });
    });
    expect(stored()?.at(-1)?.name).toBe("Szenario");
    press("Neu");
    expect(screen.getByText(/Mehr als 20 Szenarien/)).toBeInTheDocument();
    act(() => {
      for (const s of stored() ?? []) removeScenario(s.id);
    });
    expect(useTopology.getState().topology).not.toHaveProperty("scenarios");
    expect(card().getByText("Noch kein Szenario")).toBeInTheDocument();
  });
});

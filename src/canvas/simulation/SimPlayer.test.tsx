import { ReactFlowProvider } from "@xyflow/react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { lineLength, tracePath } from "../connect/route";
import type { ReactNode } from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnyCard, Topology } from "../../schema";
import {
  useCatalog,
  useSettings,
  useSim,
  useTopology,
  useUi,
} from "../../store";
import { PalettePanel } from "../../panels/PalettePanel";
import { ToastProvider } from "../../ui/Toast";
import { Canvas } from "../Canvas";

const wrapper = ({ children }: { children: ReactNode }) => (
  <ToastProvider>
    <ReactFlowProvider>{children}</ReactFlowProvider>
  </ToastProvider>
);

const cards: AnyCard[] = [
  { kind: "egk", expires: "2027-01-01", pinActive: true },
  { kind: "hba", expires: "2027-01-01", unlocked: true },
  { kind: "smcb", expires: "2027-01-01", unlocked: true },
];
const TYPE: Record<string, string> = {
  sw: "switch",
  rt: "router",
  net: "internet",
  zn: "zentral",
};

// Praxis mit zwei Terminals: das Ausstellen verlangt dann die Terminalwahl.
function praxis(terminals: string[]): Topology {
  const ids = [
    "pvs",
    "sw",
    "kon",
    "rt",
    "net",
    "vpn",
    "zn",
    "vsdm",
    "erp",
    "idp",
    "idpsek",
    ...terminals,
  ];
  const links: [string, string][] = [
    ["sw", "pvs"],
    ["sw", "kon"],
    ["kon", "rt"],
    ["rt", "net"],
    ["net", "vpn"],
    ["vpn", "zn"],
    ["net", "erp"],
    ["net", "idp"],
    ["net", "idpsek"],
    ["zn", "vsdm"],
    ["zn", "erp"],
    ["zn", "idp"],
    ["zn", "idpsek"],
    ...terminals.map((t): [string, string] => ["sw", t]),
  ];
  return {
    name: "t",
    description: "",
    simDate: "2026-11-01",
    zones: [],
    nodes: ids.map((id, i) => ({
      id,
      type: TYPE[id] ?? id.replace(/\d$/, ""),
      position: { x: 200 * (i % 5), y: 120 * Math.floor(i / 5) },
      fault: false,
      ...(id.startsWith("kt") ? { cards } : {}),
    })),
    edges: links.map(([a, b]) => ({
      id: `${a}-${b}`,
      fault: false,
      ends: [
        { node: a, port: "p" },
        { node: b, port: "p" },
      ],
    })),
  };
}

const el = (sel: string, id: string) => {
  const e = document.querySelector<HTMLElement>(`${sel}[data-id="${id}"]`);
  if (!e) throw new Error(`${id} fehlt`);
  return e;
};
const node = (id: string) => el(".react-flow__node", id);

const start = (terminal?: string) => {
  act(() => {
    useUi.getState().startAction({
      nodeId: "pvs",
      actionId: "erezept-ausstellen",
      ...(terminal && { terminal }),
    });
  });
};
const live = () => {
  const e = document.querySelector(".tiv-sim__text");
  if (!e) throw new Error("Player fehlt");
  return e;
};

beforeEach(() => {
  useSettings.setState({ mode: "advanced", reduceMotion: false });
  useUi.setState({ selection: undefined, pendingAction: undefined });
  useSim.getState().send({ tempo: 1 });
  useSim.getState().close();
  useTopology.getState().reset(praxis(["kt"]));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("SimPlayer (FR-9, FR-10, Regelwerk 7)", () => {
  it("übernimmt die gewählte Aktion, meldet den Schritt per aria-live und hebt ihn hervor", () => {
    render(<Canvas />, { wrapper });
    start();
    expect(
      screen.getByRole("group", { name: /E-Rezept ausstellen/ }),
    ).toHaveFocus();
    expect(live()).toHaveAttribute("aria-live", "polite");
    expect(live().textContent).toContain("Einrichtung weist sich aus");
    expect(screen.getByText(/Schritt 1 von 9/)).toBeInTheDocument();
    expect(useUi.getState().pendingAction).toBeUndefined();
    expect(node("pvs")).toHaveClass("is-sim");
    expect(node("kon")).toHaveClass("is-sim");
    expect(node("rt")).not.toHaveClass("is-sim");
    expect(node("pvs")).toHaveAccessibleName(/aktueller Schritt/);
  });

  it("zeigt je Schritt ein Paket, bei reduzierter Bewegung keins (FR-9, D6)", () => {
    const { unmount } = render(<Canvas />, { wrapper });
    start();
    expect(document.querySelector(".tiv-packet")).not.toBeNull();
    unmount();
    useSim.getState().close();
    useSettings.setState({ reduceMotion: true });
    render(<Canvas />, { wrapper });
    start();
    expect(document.querySelector(".tiv-packet")).toBeNull();
    expect(node("pvs")).toHaveClass("is-sim");
  });

  const spot = () => {
    const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(
      document.querySelector<HTMLElement>(".tiv-packet")?.style.transform ?? "",
    );
    return m && { x: Number(m[1]), y: Number(m[2]) };
  };
  const tick = () => {
    act(() => {
      vi.advanceTimersByTime(50);
    });
  };
  const fakeFrames = () => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"],
    });
  };

  it("das Paket läuft durch die Gelenkpunkte, in Laufrichtung (L-12, #516)", () => {
    fakeFrames();
    // erste Teilstrecke pvs -> sw; die Kante ist von sw nach pvs angelegt
    useTopology.getState().setWaypoints("sw-pvs", [
      { x: 300, y: 555 },
      { x: 777, y: 555 },
    ]);
    render(<Canvas />, { wrapper });
    start();
    const along: number[] = [];
    for (let t = 0; t < useSim.getState().travel; t += 50) {
      const p = spot();
      if (p?.y === 555) along.push(p.x);
      tick();
    }
    expect(along.length).toBeGreaterThan(3);
    expect(along).toEqual([...along].sort((a, b) => b - a));
  });

  it("gibt langen Teilstrecken mehr Zeit als kurzen (#495)", () => {
    render(<Canvas />, { wrapper });
    start();
    const before = useSim.getState().travel;
    act(() => {
      useSim.getState().close();
      useTopology.getState().setWaypoints("sw-pvs", [{ x: 300, y: 4000 }]);
    });
    start();
    expect(useSim.getState().travel).toBeGreaterThan(before);
  });

  it("das Paket läuft auch gebündelt und auf dem Rückweg auf der gezeichneten Leitung (#495, #516)", async () => {
    fakeFrames();
    act(() => {
      useUi.getState().setView({ route: "ortho" });
    });
    render(<Canvas />, { wrapper });
    start();
    await waitFor(() => {
      expect(document.querySelector(".is-hop path.tiv-edge")).not.toBeNull();
    });
    for (let i = 0; i < 9; i++) {
      for (let t = 0; t < useSim.getState().travel; t += 50) {
        const p = spot();
        const d = document
          .querySelector(".is-hop path.tiv-edge")
          ?.getAttribute("d");
        if (!p || !d) throw new Error("Paket oder Leitung fehlt");
        // Auf der rechtwinkligen Leitung kostet der Umweg über das Paket nichts
        const line = tracePath(d);
        const off = line.slice(1).map((b, k) => {
          const a = line[k] ?? b;
          return lineLength([a, p, b]) - lineLength([a, b]);
        });
        expect(Math.min(...off)).toBeLessThan(0.01);
        tick();
      }
      act(() => {
        useSim.getState().send("next");
      });
    }
    act(() => {
      useUi.getState().setView({ route: "curve" });
    });
  });

  it("bedient sich per Tastatur: Pfeiltasten, Leertaste, Esc", async () => {
    const user = userEvent.setup();
    render(<Canvas />, { wrapper });
    start();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByText(/Schritt 2 von 9/)).toBeInTheDocument();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByText(/Schritt 1 von 9/)).toBeInTheDocument();
    await user.keyboard(" ");
    expect(useSim.getState().sim.status).toBe("paused");
    await user.keyboard(" ");
    expect(useSim.getState().sim.status).toBe("running");
    await user.keyboard("{Escape}");
    expect(useSim.getState().sim.status).toBe("cancelled");
    expect(live()).toHaveTextContent("abgebrochen");
    await user.click(screen.getByRole("button", { name: "Schließen" }));
    expect(screen.queryByRole("group", { name: /Simulation/ })).toBeNull();
    expect(node("pvs")).toHaveFocus();
  });

  it("[#333] zeigt zu jedem Schritt die Quelle: Fundstelle des Schritts, sonst Dokumente des Ablaufs", () => {
    const catalog = useCatalog.getState().catalog;
    const flows = catalog.flows.map((f) =>
      f.id === "erezept"
        ? {
            ...f,
            steps: f.steps.map((s, i) =>
              i === 0
                ? { ...s, refs: [{ source: "gemSpec_KT", at: "Kap. 1" }] }
                : { ...s, refs: undefined },
            ),
          }
        : f,
    );
    useCatalog.setState({ catalog: { ...catalog, flows } });
    try {
      render(<Canvas />, { wrapper });
      start();
      const refs = () => document.querySelector(".tiv-sim .tiv-refs");
      expect(refs()).toHaveTextContent(/^Quelle: gemSpec_KT, Kap. 1$/);
      for (let i = 0; i < 3; i++)
        act(() => {
          useSim.getState().send("next");
        });
      expect(refs()).toHaveTextContent(
        /^Quelle: gemILF_PS_eRp; gemSpec_FD_eRp/,
      );
      expect(
        screen.getByRole("link", { name: "gemILF_PS_eRp" }),
      ).toHaveAttribute("href", expect.stringMatching(/^https:/));
    } finally {
      useCatalog.setState({ catalog });
    }
  });

  it("[#316] zeigt die Technikzeile nur bei Schritten mit Technik, nach der Störung und nicht nach Abbruch", () => {
    const tech = () => live().querySelector(".tiv-sim__tech");
    const next = (n: number) => {
      for (let i = 0; i < n; i++)
        act(() => {
          useSim.getState().send("next");
        });
    };
    render(<Canvas />, { wrapper });
    start();
    next(4);
    expect(tech()).toBeNull();
    next(2);
    expect(tech()).toHaveTextContent("Technik: QES, SICCT, ISO 7816");
    act(() => {
      useSim.getState().send("cancel");
    });
    expect(tech()).toBeNull();

    act(() => {
      useSim.getState().close();
      useTopology.getState().toggleFault("rt");
    });
    start();
    next(1);
    expect(live().textContent).toMatch(/ist ausgefallen\..*Technik: /);
  });

  it("spielt von selbst ab, Tempo verkürzt die Wartezeit, am Ende steht „beendet“", () => {
    vi.useFakeTimers();
    render(<Canvas />, { wrapper });
    start();
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(useSim.getState().sim.step).toBe(0);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(useSim.getState().sim.step).toBe(1);
    act(() => {
      useSim.getState().send({ tempo: 2 });
    });
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(useSim.getState().sim.step).toBe(2);
    for (let i = 0; i < 9; i++)
      act(() => {
        vi.advanceTimersByTime(2000);
      });
    expect(useSim.getState().sim.status).toBe("done");
    expect(live()).toHaveTextContent("Ablauf beendet");
  });

  it("stellt das Tempo per Regler von 0,1 bis 0,5 in 0,1-Schritten ein", () => {
    render(<Canvas />, { wrapper });
    start();
    const slider = screen.getByRole("slider", { name: "Tempo" });
    expect(slider).toHaveAttribute("min", "0.1");
    expect(slider).toHaveAttribute("max", "0.5");
    expect(slider).toHaveAttribute("step", "0.1");
    fireEvent.change(slider, { target: { value: "0.3" } });
    expect(useSim.getState().sim.tempo).toBe(0.3);
    expect(slider).toHaveAttribute("aria-valuetext", "0.3×");
    expect(screen.queryByRole("spinbutton")).toBeNull();
  });

  it("Palette und Drop fügen während der Simulation nichts hinzu", async () => {
    const user = userEvent.setup();
    render(
      <>
        <PalettePanel menu="Alle" />
        <Canvas />
      </>,
      { wrapper },
    );
    start();
    const before = useTopology.getState().topology.nodes.length;
    await user.click(
      screen.getByRole("button", {
        name: /PVS Praxisverwaltungssystem hinzufügen/,
      }),
    );
    expect(useTopology.getState().topology.nodes).toHaveLength(before);
    expect(useSim.getState().sim.status).toBe("running");
  });

  it("sperrt die Topologie während der Simulation und gibt sie danach frei", async () => {
    const user = userEvent.setup();
    render(<Canvas />, { wrapper });
    expect(node("pvs")).toHaveClass("draggable");
    start();
    expect(node("pvs")).not.toHaveClass("draggable");
    await user.keyboard("{Escape}");
    expect(node("pvs")).toHaveClass("draggable");
  });

  it.each([
    [
      "Störung",
      () => {
        useTopology.getState().toggleFault("rt");
      },
    ],
    [
      "Rückgängig",
      () => {
        useTopology.getState().undo();
      },
    ],
    [
      "Öffnen",
      () => {
        useTopology.getState().replace(praxis([]));
      },
    ],
    [
      "Moduswechsel",
      () => {
        useSettings.setState({ mode: "simple" });
      },
    ],
  ])("%s bricht die laufende Simulation ab", (_, act_) => {
    useTopology.getState().toggleFault("sw-pvs");
    render(<Canvas />, { wrapper });
    start();
    act(act_);
    expect(useSim.getState().sim.status).toBe("cancelled");
  });

  it("Änderung nach dem Ende bricht ab, „Zurück“ setzt nichts Veraltetes fort", () => {
    render(<Canvas />, { wrapper });
    start();
    for (let i = 0; i < 9; i++)
      act(() => {
        useSim.getState().send("next");
      });
    expect(useSim.getState().sim.status).toBe("done");
    act(() => {
      useTopology.getState().toggleFault("rt");
    });
    expect(useSim.getState().sim.status).toBe("cancelled");
    act(() => {
      useSim.getState().send("prev");
    });
    expect(useSim.getState().sim.status).toBe("cancelled");
  });

  // Praxis mit TI-2.0-Diensten am Internet
  const ti2 = (terminals: string[], services: string[]) => {
    const t = praxis(terminals);
    useTopology.getState().reset({
      ...t,
      nodes: [
        ...t.nodes,
        ...services.map((id) => ({
          id,
          type: id,
          position: { x: 0, y: 400 },
          fault: false,
        })),
      ],
      edges: [
        ...t.edges,
        ...services.map((id): Topology["edges"][number] => ({
          id: `net-${id}`,
          fault: false,
          ends: [
            { node: "net", port: "p" },
            { node: id, port: "p" },
          ],
        })),
      ],
    });
  };
  const nexts = (n: number) => {
    for (let i = 0; i < n; i++)
      act(() => {
        useSim.getState().send("next");
      });
  };

  it("ZETA-Anmeldung stellt den Token nach dem Ende einmal aus, ohne abzubrechen (#204)", () => {
    ti2(["kt"], ["zeta"]);
    render(<Canvas />, { wrapper });
    act(() => {
      useUi
        .getState()
        .startAction({ nodeId: "pvs", actionId: "zeta-anmelden" });
    });
    nexts(5);
    expect(useTopology.getState().topology.tokens).toBeUndefined();
    nexts(1);
    expect(useSim.getState().sim.status).toBe("done");
    expect(useTopology.getState().topology.tokens?.zeta).toBe("2026-11-01");
    expect(live()).toHaveTextContent("Ablauf beendet");
    // „Zurück“ und „Weiter“ stellen nicht erneut aus
    const steps = useTopology.getState().past.length;
    act(() => {
      useSim.getState().send("prev");
    });
    nexts(1);
    expect(useTopology.getState().past.length).toBe(steps);
    // ein Schritt für Rückgängig
    act(() => {
      useTopology.getState().undo();
    });
    expect(useTopology.getState().topology.tokens).toBeUndefined();
  });

  it("Abbruch vor dem Ende und ein Ablauf mit Problem stellen keinen Token aus (#204)", () => {
    ti2(["kt"], ["zeta"]);
    render(<Canvas />, { wrapper });
    act(() => {
      useUi
        .getState()
        .startAction({ nodeId: "pvs", actionId: "zeta-anmelden" });
    });
    nexts(2);
    act(() => {
      useSim.getState().send("cancel");
    });
    expect(useTopology.getState().topology.tokens).toBeUndefined();
    // Der ZETA Guard fehlt erst nach dem Start: die Schritte haben kein Ziel
    ti2(["kt"], []);
    act(() => {
      useUi
        .getState()
        .startAction({ nodeId: "pvs", actionId: "zeta-anmelden" });
    });
    nexts(6);
    expect(useSim.getState().sim.status).toBe("done");
    expect(useTopology.getState().topology.tokens).toBeUndefined();
  });

  it("PoPP-Token: die eGK im gewählten Terminal bekommt id und Token (#204)", () => {
    ti2(["kt", "kt2"], ["popp"]);
    render(<Canvas />, { wrapper });
    act(() => {
      useUi.getState().startAction({
        nodeId: "pvs",
        actionId: "popp-token-beantragen",
        terminal: "kt2",
      });
    });
    nexts(5);
    const t = useTopology.getState().topology;
    expect(t.tokens?.popp).toEqual(["egk-1"]);
    const egkOf = (id: string) =>
      t.nodes.find((n) => n.id === id)?.cards?.find((c) => c.kind === "egk");
    expect(egkOf("kt2")?.id).toBe("egk-1");
    expect(egkOf("kt")?.id).toBeUndefined();
  });

  it("zeigt „Kartenterminal wählen“, wenn mehrere Terminals passen und keines gewählt ist", async () => {
    const user = userEvent.setup();
    useTopology.getState().reset(praxis(["kt", "kt2"]));
    render(<Canvas />, { wrapper });
    start();
    await user.keyboard(
      "{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}",
    );
    expect(live()).toHaveTextContent("Kartenterminal wählen");
  });

  it("bindet mit gewähltem Terminal ohne Problem", async () => {
    const user = userEvent.setup();
    useTopology.getState().reset(praxis(["kt", "kt2"]));
    render(<Canvas />, { wrapper });
    start("kt2");
    await user.keyboard(
      "{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}",
    );
    expect(live()).not.toHaveTextContent("Kartenterminal wählen");
    expect(node("kt2")).toHaveClass("is-sim");
  });

  it("nennt den Ausfall auf dem Weg", () => {
    useTopology.getState().toggleFault("sw");
    render(<Canvas />, { wrapper });
    start();
    expect(live().textContent).toContain("ausgefallen");
  });

  const timeline = () =>
    within(screen.getByRole("list", { name: "Schritte" })).getAllByRole(
      "listitem",
    );
  // Zustandstext je Knoten, exakt (sr-only-Span)
  const states = () =>
    timeline().map((li) => li.querySelector(".tiv-sr-only")?.textContent);

  it("zeigt die Schritte als Timeline mit Zustand als Text (#260)", async () => {
    const user = userEvent.setup();
    render(<Canvas />, { wrapper });
    start();
    expect(timeline()).toHaveLength(9);
    expect(timeline()[0]).toHaveAttribute("aria-current", "step");
    expect(states().slice(0, 2)).toEqual(["aktuell", "offen"]);
    await user.keyboard("{ArrowRight}");
    expect(states().slice(0, 3)).toEqual(["erledigt", "aktuell", "offen"]);
    expect(timeline()[1]).toHaveAttribute("aria-current", "step");
    await user.keyboard("{ArrowLeft}");
    expect(states().slice(0, 2)).toEqual(["aktuell", "offen"]);
    await user.keyboard("{ArrowRight}{Escape}");
    expect(states()[1]).toBe("abgebrochen");
  });

  it("Klick auf einen Knoten springt zum Schritt (#260)", async () => {
    const user = userEvent.setup();
    render(<Canvas />, { wrapper });
    start();
    await user.click(screen.getByRole("button", { name: "Zu Schritt 4" }));
    expect(states().slice(2, 5)).toEqual(["erledigt", "aktuell", "offen"]);
    expect(timeline()[3]).toHaveAttribute("aria-current", "step");
    await user.click(screen.getByRole("button", { name: "Zu Schritt 1" }));
    expect(states().slice(0, 2)).toEqual(["aktuell", "offen"]);
  });

  it("Timeline: am Ende alle erledigt, ohne aktuellen Knoten (#260)", () => {
    render(<Canvas />, { wrapper });
    start();
    for (let i = 0; i < 20 && useSim.getState().sim.status !== "done"; i++)
      act(() => {
        useSim.getState().send("next");
      });
    expect(useSim.getState().sim.status).toBe("done");
    expect(new Set(states())).toEqual(new Set(["erledigt"]));
    for (const li of timeline()) expect(li).not.toHaveAttribute("aria-current");
  });

  it("Timeline: gestörter Schritt erst ab Erreichen „gestört“ (#260)", () => {
    act(() => {
      useTopology.getState().toggleFault("sw");
    });
    render(<Canvas />, { wrapper });
    start();
    expect(states()[0]).toBe("gestört");
    expect(timeline()[0]).toHaveAttribute("aria-current", "step");
    expect(states()[1]).toBe("offen");
  });

  it("setzt die Einstellung „Bewegung reduzieren“ auf die Canvas um", () => {
    useSettings.setState({ reduceMotion: true });
    const { container } = render(<Canvas />, { wrapper });
    expect(container.querySelector(".is-reduced-motion")).not.toBeNull();
  });
});

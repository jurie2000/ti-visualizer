import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  shareProject,
  useCatalog,
  usePwa,
  useScenario,
  useSim,
  useUi,
  VIEW_HASH,
  type SharedView,
} from "../store";
import { Viewer } from "./Viewer";

const preset = (id: string) => {
  const p = useCatalog.getState().catalog.presets.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p.topology;
};

/** Ansicht wie nach dem Öffnen eines Links. */
async function show(id: string, view: SharedView) {
  const { link } = shareProject(preset(id), view);
  location.hash = VIEW_HASH + (link.split(VIEW_HASH)[1] ?? "");
  render(<Viewer />);
  await screen.findByRole("heading", { name: preset(id).name });
}
const press = (name: string | RegExp) =>
  userEvent.click(screen.getByRole("button", { name }));
/** Einträge von „Mehr“: jsdom öffnet Popover nicht. */
const choose = (name: string) =>
  userEvent.click(screen.getByRole("button", { name, hidden: true }));
const step = () => useSim.getState().sim.step;

const REZEPT = { start: { node: "pc1", action: "erezept-ausstellen" } };

beforeEach(() => {
  sessionStorage.clear();
  location.hash = "";
});
afterEach(() => {
  act(() => {
    useScenario.getState().stop();
    useUi.getState().openDialog(undefined);
    usePwa.setState({ update: undefined });
  });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Ansicht (H-1, H-3)", () => {
  it("startet, hält an und geht Schritte vor und zurück", async () => {
    await show("praxis", { ...REZEPT, space: false });
    await press(/^Abspielen: /);
    const pause = screen.getByRole("button", { name: "Pause" });
    expect(pause).toHaveFocus();
    expect(screen.getByText(/Schritt 1 von/)).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Schritt zurück" }),
    ).toBeDisabled();

    await userEvent.click(pause);
    expect(useSim.getState().sim.status).toBe("paused");
    await press("Nächster Schritt");
    expect(step()).toBe(1);
    // Angehalten läuft der gewählte Schritt einmal
    expect(useSim.getState().sim.status).toBe("running");
    await press("Schritt zurück");
    expect(step()).toBe(0);
  });

  it("lässt sich mit Tasten bedienen", async () => {
    await show("praxis", { ...REZEPT, space: false });
    await press(/^Abspielen: /);
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(step()).toBe(1);
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });
    expect(step()).toBe(0);
    fireEvent.keyDown(document.body, { key: " " });
    expect(useSim.getState().sim.status).toBe("paused");
    fireEvent.keyDown(document.body, { key: "x" });
    expect(useSim.getState().sim.status).toBe("paused");
  });

  it("zeigt am Ende „Fertig“ und spielt noch einmal", async () => {
    await show("praxis", { ...REZEPT, space: false });
    await press(/^Abspielen: /);
    const last = useSim.getState().steps.length;
    for (let i = 0; i < last; i++)
      fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(screen.getByText("Fertig")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Nächster Schritt" }),
    ).toBeDisabled();
    await press("Nochmal");
    expect(step()).toBe(0);
    expect(useSim.getState().sim.status).toBe("running");
  });

  it("hält an, solange die Liste offen ist, und wechselt den Ablauf", async () => {
    await show("praxis", { ...REZEPT, space: false });
    await press(/^Abspielen: /);
    await press("Alle Abläufe");
    expect(useSim.getState().sim.status).toBe("paused");
    const list = screen.getByRole("dialog", { name: "Abläufe" });
    expect(within(list).getByText("läuft gerade")).toBeVisible();
    await userEvent.click(
      within(list).getByRole("button", { name: /schließen/i }),
    );
    expect(useSim.getState().sim.status).toBe("running");

    await press("Alle Abläufe");
    const before = useSim.getState().name;
    await userEvent.click(
      within(list).getByRole("button", { name: /^eAU ausstellen/ }),
    );
    expect(useSim.getState().name).not.toBe(before);
    expect(step()).toBe(0);
  });

  it("[S-2] spielt ein Szenario Kapitel für Kapitel", async () => {
    const scenario = preset("klinikum").scenarios?.[0]?.id ?? "";
    await show("klinikum", { start: { scenario }, space: false });
    await press(/^Abspielen: /);
    expect(screen.getByText(/^Kapitel 1 von/)).toBeVisible();
    const run = () => useScenario.getState().run;
    expect(run()?.phase).toBe("weg");
    // Im Plan steht der Weg nur zwei Sekunden an
    expect(run()?.elapsed).toBeGreaterThan(0);
    await press("Pause");
    expect(run()?.since).toBeUndefined();
    // Kapitel 1 ist die Fahrt des Rettungswagens, Kapitel 2 beginnt mit einem Weg
    await press("Nächster Schritt");
    await vi.waitFor(() => {
      expect(run()).toMatchObject({ at: 1, phase: "weg" });
    });
    await press("Nächster Schritt");
    await vi.waitFor(() => {
      expect(run()).toMatchObject({ at: 1, phase: "aktion" });
    });
    // Beschriftung und Balken gehen mit jedem Schritt weiter (#594)
    const shown = () => [
      screen.getByText(/Schritt \d+ von/).textContent,
      screen.getByRole("img", { name: /^Kapitel 2 von/ }).children[1]
        ?.firstElementChild,
    ];
    const total = useSim.getState().steps.length;
    for (const n of [1, 2]) {
      const [text, bar] = shown();
      expect(text).toContain(`Schritt ${String(n)} von ${String(total)}`);
      expect(bar).toHaveStyle({ width: `${String((n / total) * 100)}%` });
      await press(n === 1 ? "Nächster Schritt" : "Schritt zurück");
    }
    await press("Schritt zurück");
    expect(run()).toMatchObject({ at: 1, phase: "weg" });
    await press("Schritt zurück");
    expect(run()).toMatchObject({ at: 0, phase: "weg" });
  });

  it("[H-4] „Übersicht“ löst die Ansicht vom Paket, „Paket folgen“ kehrt zurück", async () => {
    // Schmaler Bildschirm: der Plan passt nicht lesbar ins Bild
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query) =>
        ({
          matches: query.includes("width") || query.includes("coarse"),
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    await show("praxis", { ...REZEPT, space: false });
    await press("Übersicht");
    expect(useUi.getState().steered).toBe(false);
    await press(/^Abspielen: /);
    await press("Übersicht");
    expect(useUi.getState().steered).toBe(true);
    await press("Paket folgen");
    expect(useUi.getState().steered).toBe(false);
    expect(screen.getByRole("button", { name: "Übersicht" })).toBeVisible();
  });

  it("[H-2] „Mehr“ führt zu Teilen, Impressum, Kopie und Startseite", async () => {
    await show("praxis", { ...REZEPT, space: false });
    await choose("Teilen");
    expect(
      screen.getByRole("dialog", { name: "Projekt teilen" }),
    ).toBeVisible();
    await choose("Impressum");
    expect(screen.getByRole("dialog", { name: /Impressum/ })).toBeVisible();
    await choose("Kopie bearbeiten");
    expect(location.hash).toBe("#/modellieren");
    expect(sessionStorage.getItem("tiv-kopie")).toMatch(/^2\./);
  });

  it("[H-7] nennt bei einem beschädigten Link den Grund", async () => {
    location.hash = `${VIEW_HASH}1.kaputt`;
    render(<Viewer />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /unvollständig oder beschädigt/,
    );
    expect(screen.getByRole("link", { name: "Zur Startseite" })).toBeVisible();
  });
});

describe("Neue Version in der Ansicht (H-6)", () => {
  const ready = () => {
    const update = vi.fn();
    act(() => {
      usePwa.setState({ update });
    });
    return update;
  };

  it("lädt sie selbst, wenn der Link nicht lesbar ist", async () => {
    location.hash = `${VIEW_HASH}9.neu`;
    render(<Viewer />);
    await screen.findByRole("alert");
    expect(ready()).toHaveBeenCalledOnce();
  });

  it("wartet, solange ein Projekt zu sehen ist, und lädt sie auf der Startseite", async () => {
    await show("praxis", { ...REZEPT, space: false });
    const update = ready();
    expect(update).not.toHaveBeenCalled();
    await choose("Zur Startseite");
    await screen.findByRole("heading", { name: "TI Visualizer" });
    expect(update).toHaveBeenCalledOnce();
  });

  it("lädt neu, wenn ein anderer Tab sie aktiviert, nur ohne gezeigtes Projekt", async () => {
    const serviceWorker = new EventTarget();
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: serviceWorker,
    });
    try {
      await show("praxis", { ...REZEPT, space: false });
      const reload = vi.fn();
      const activate = () =>
        serviceWorker.dispatchEvent(new Event("controllerchange"));
      vi.stubGlobal("location", { hash: location.hash, reload });
      activate();
      expect(reload).not.toHaveBeenCalled();
      vi.unstubAllGlobals();

      await choose("Zur Startseite");
      await screen.findByRole("heading", { name: "TI Visualizer" });
      vi.stubGlobal("location", { hash: location.hash, reload });
      activate();
      expect(reload).toHaveBeenCalledOnce();
    } finally {
      Reflect.deleteProperty(navigator, "serviceWorker");
    }
  });
});

describe("Startseite auf dem Handy (H-8)", () => {
  it("öffnet ein Beispiel in der Ansicht", async () => {
    render(<Viewer />);
    await press(/Beispiel ansehen/);
    await press("Zurück");
    await press(/Beispiel ansehen/);
    await press(/^Arztpraxis Dr/);
    expect(
      await screen.findByRole("heading", { name: preset("praxis").name }),
    ).toBeVisible();
    await choose("Zur Startseite");
    expect(
      await screen.findByRole("heading", { name: "TI Visualizer" }),
    ).toBeVisible();
  });

  it("öffnet eine Datei und nennt sonst den Grund", async () => {
    render(<Viewer />);
    const input = screen.getByLabelText("Datei auswählen");
    await userEvent.upload(
      input,
      new File(["kein JSON"], "a.json", { type: "application/json" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Das hat nicht geklappt.",
    );
    const { serialize } = await import("../persistence/serialize");
    await userEvent.upload(
      input,
      new File(
        [serialize(preset("apotheke"), useCatalog.getState().catalog)],
        "b.tiv.json",
        {
          type: "application/json",
        },
      ),
    );
    expect(
      await screen.findByRole("heading", { name: preset("apotheke").name }),
    ).toBeVisible();
  });

  it("rät vom Modellieren ab und lässt es trotzdem zu", async () => {
    render(<Viewer />);
    await press("Trotzdem modellieren");
    const notice = screen.getByRole("dialog", {
      name: "Modellieren ist am Handy nicht empfohlen",
    });
    await userEvent.click(
      within(notice).getByRole("button", { name: "Nur ansehen" }),
    );
    expect(notice).not.toBeVisible();
    await press("Trotzdem modellieren");
    await userEvent.click(
      within(notice).getByRole("button", { name: "Trotzdem modellieren" }),
    );
    expect(location.hash).toBe("#/modellieren");
    expect(sessionStorage.getItem("tiv-modellieren")).toBe("1");
  });
});

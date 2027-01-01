import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { exampleTopology } from "../engine/flow/examples";
import { loadCatalog } from "../schema";
import {
  openTopology,
  useFile,
  useLexicon,
  useTopology,
  useUi,
} from "../store";
import { emptyTopology } from "../store/topologyStore";
import { LexiconCard } from "./LexiconCard";
import { BuildHint } from "./BuildHint";
import { LexiconPage } from "./LexiconPage";

const catalog = loadCatalog();
const action = "erezept-ausstellen";
const base = catalog.examples.find((x) => x.actions.includes(action));
if (!base) throw new Error("Beispiel fehlt");
const full = exampleTopology(base, catalog);

const load = (topology = full) => {
  useTopology.setState({ topology });
};
const card = () => screen.getByRole("region", { name: "Angepinnte Aktion" });
const graph = () => within(card()).getByRole("img", { name: /^Schaubild/ });

beforeEach(() => {
  useLexicon.setState({ pinned: "", mini: false });
});
afterEach(() => {
  load(emptyTopology());
  useUi.setState({ pendingAction: undefined, selection: undefined });
});

describe("Lexikon-Karte (#656, #657)", () => {
  it("[M-22] angepinnt bleibt gespeichert, Lösen entfernt das Fenster", async () => {
    const user = userEvent.setup();
    useLexicon.getState().patch({ pinned: action });
    render(<LexiconCard />);
    expect(
      JSON.parse(localStorage.getItem("tiv-lexikon") ?? "{}"),
    ).toMatchObject({ state: { pinned: action, mini: false } });
    await user.click(screen.getByRole("button", { name: "Aktion lösen" }));
    expect(screen.queryByRole("region")).toBeNull();
    expect(useLexicon.getState().pinned).toBe("");
  });

  it("[M-22] eine neu geöffnete Fläche hat nichts angepinnt", () => {
    useFile.getState().markSaved(useTopology.getState().topology, null, null);
    useLexicon.getState().patch({ pinned: action });
    openTopology(emptyTopology());
    expect(useLexicon.getState().pinned).toBe("");
  });

  it("[M-22] Anpinnen auf der Aktionsseite führt zurück zum Canvas", async () => {
    const user = userEvent.setup();
    location.hash = `#/lexikon/aktion/${action}`;
    render(<LexiconPage entry={`aktion/${action}`} canPin />);
    await user.click(
      screen.getByRole("button", { name: "Im Canvas anpinnen" }),
    );
    expect(useLexicon.getState().pinned).toBe(action);
    expect(location.hash).toBe("");
    await user.click(screen.getByRole("button", { name: /wieder lösen/ }));
    expect(useLexicon.getState().pinned).toBe("");
  });

  it("[M-23] startet die Aktion aus der Karte und klappt ein", async () => {
    const user = userEvent.setup();
    load();
    useLexicon.setState({ pinned: action });
    render(<LexiconCard />);
    expect(graph()).toHaveAccessibleName(/Konnektor vorhanden/);
    await user.click(
      screen.getByRole("button", { name: /^Im Canvas ausführen/ }),
    );
    expect(useUi.getState().pendingAction?.actionId).toBe(action);
    expect(
      screen.getByRole("button", { name: /^E-Rezept ausstellen/ }),
    ).toBeVisible();
  });

  it("[M-23] ohne HBA steht „fehlt“ am Kartenterminal und es gibt keinen Start", () => {
    load({
      ...full,
      nodes: full.nodes.map((n) => ({
        ...n,
        ...(n.cards && { cards: n.cards.filter((c) => c.kind !== "hba") }),
      })),
    });
    useLexicon.setState({ pinned: action });
    render(<LexiconCard />);
    expect(graph()).toHaveAccessibleName(/eHealth-KT fehlt/);
    expect(within(card()).getByText("HBA fehlt")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /ausführen/ })).toBeNull();
  });

  it("[M-23] ohne Konnektor bleibt das Terminal mit gesteckten Karten grün", () => {
    const kon = full.nodes.find((n) => n.type === "kon")?.id;
    load({
      ...full,
      nodes: full.nodes.filter((n) => n.id !== kon),
      edges: full.edges.filter((e) => e.ends.every((x) => x.node !== kon)),
    });
    useLexicon.setState({ pinned: action });
    render(<LexiconCard />);
    expect(graph()).toHaveAccessibleName(/Konnektor fehlt/);
    expect(graph()).toHaveAccessibleName(/eHealth-KT vorhanden/);
  });

  it("[M-23] ein Ausfall steht im Schaubild", () => {
    load({
      ...full,
      nodes: full.nodes.map((n) =>
        n.type === "kon" ? { ...n, fault: true } : n,
      ),
    });
    useLexicon.setState({ pinned: action });
    render(<LexiconCard />);
    expect(graph()).toHaveAccessibleName(/Konnektor Ausfall/);
    expect(
      screen.getByRole("button", { name: /^Bis zum Ausfall ausführen/ }),
    ).toBeEnabled();
  });

  it("[M-22] der Hinweis auf der leeren Fläche öffnet die Aktionen", async () => {
    const user = userEvent.setup();
    render(<BuildHint />);
    await user.click(screen.getByRole("button", { name: "Aktionen ansehen" }));
    expect(location.hash).toBe("#/lexikon/aktion");
    location.hash = "";
  });
});

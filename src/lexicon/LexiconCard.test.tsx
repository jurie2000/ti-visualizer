import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { exampleTopology } from "../engine/flow/examples";
import { loadCatalog } from "../schema";
import { useLexicon, useTopology, useUi } from "../store";
import { emptyTopology } from "../store/topologyStore";
import { LexiconCard } from "./LexiconCard";
import { BuildHint } from "./BuildHint";

const catalog = loadCatalog();
const action = "erezept-ausstellen";
const base = catalog.examples.find((x) => x.actions.includes(action));
if (!base) throw new Error("Beispiel fehlt");
const full = exampleTopology(base, catalog);

const load = (topology = full) => {
  useTopology.setState({ topology });
};
const card = () => screen.getByRole("region", { name: "Lexikon" });
const graph = () => within(card()).getByRole("img", { name: /^Schaubild/ });

beforeEach(() => {
  useLexicon.setState({
    view: "closed",
    tab: "komponenten",
    entry: "",
    query: "",
  });
});
afterEach(() => {
  load(emptyTopology());
  useUi.setState({ pendingAction: undefined, selection: undefined });
});

describe("Lexikon-Karte (#656, #657)", () => {
  it("[M-22] Suche und Eintrag bleiben über Schließen und Neuladen gemerkt", async () => {
    const user = userEvent.setup();
    useLexicon.getState().show("aktion");
    render(<LexiconCard />);
    await user.type(screen.getByRole("searchbox"), "E-Rezept ausstellen");
    await user.click(
      within(card()).getByRole("button", { name: /E-Rezept ausstellen/ }),
    );
    await user.click(screen.getByRole("button", { name: "Lexikon schließen" }));
    expect(
      JSON.parse(localStorage.getItem("tiv-lexikon") ?? "{}"),
    ).toMatchObject({
      state: { tab: "aktion", entry: action, query: "E-Rezept ausstellen" },
    });
    act(() => {
      useLexicon.getState().patch({ view: "open" });
    });
    expect(
      screen.getByRole("heading", { name: "E-Rezept ausstellen" }),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Alle Aktionen" }));
    expect(screen.getByRole("searchbox")).toHaveValue("E-Rezept ausstellen");
  });

  it("[M-23] startet die Aktion aus der Karte und klappt ein", async () => {
    const user = userEvent.setup();
    load();
    useLexicon.getState().show("aktion", action);
    render(<LexiconCard />);
    expect(graph()).toHaveAccessibleName(/Konnektor vorhanden/);
    await user.click(
      screen.getByRole("button", { name: /^Im Canvas ausführen/ }),
    );
    expect(useUi.getState().pendingAction?.actionId).toBe(action);
    expect(
      screen.getByRole("button", { name: /^Lexikon · E-Rezept ausstellen/ }),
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
    useLexicon.getState().show("aktion", action);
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
    useLexicon.getState().show("aktion", action);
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
    useLexicon.getState().show("aktion", action);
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
    expect(useLexicon.getState()).toMatchObject({
      view: "open",
      tab: "aktion",
    });
  });
});

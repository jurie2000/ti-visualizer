import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act } from "react";
import { App } from "../app/App";
import { useIntro, useUi } from "../store";

const open = async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole("button", { name: /Leer starten/ }));
  return user;
};
const welcome = () =>
  screen.findByRole("heading", { name: "Willkommen beim TI Visualizer" });

describe("Einführung", () => {
  beforeEach(() => {
    act(() => {
      useIntro.getState().open(undefined);
      useUi.getState().setTutorial(false);
    });
  });

  // Läuft zuerst: danach gilt die Einführung in diesem Modul als gesehen
  it("[M-24] kommt beim ersten Öffnen, gilt als gesehen und zeigt nach „Überspringen“ den Hinweis", async () => {
    localStorage.removeItem("tiv.intro");
    const user = await open();
    await welcome();
    expect(localStorage.getItem("tiv.intro")).toBe("1");
    await user.click(screen.getByRole("button", { name: "Überspringen" }));
    expect(
      await screen.findByText(/jederzeit unter „Hilfe“/),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "TI Visualizer, zur Startansicht" }),
    );
    await user.click(screen.getByRole("button", { name: /Leer starten/ }));
    expect(screen.queryByRole("dialog", { name: "Einführung" })).toBeNull();
  });

  it("[M-24] startet über „Hilfe“, blättert mit den Pfeiltasten und schließt mit Escape", async () => {
    const user = await open();
    await user.click(
      screen.getByRole("button", { name: "Einführung", hidden: true }),
    );
    expect(
      await screen.findByRole("heading", { name: "Geräte holen" }),
    ).toBeInTheDocument();
    expect(useIntro.getState().rail).toBe("left");
    await user.keyboard("{ArrowRight}");
    expect(
      screen.getByRole("heading", { name: "Bauen und verbinden" }),
    ).toBeInTheDocument();
    await user.keyboard("{ArrowLeft}{Escape}");
    expect(screen.queryByRole("dialog", { name: "Einführung" })).toBeNull();
    expect(useIntro.getState().rail).toBeUndefined();
    // Der Fokus geht zurück an „Hilfe“
    expect(screen.getByRole("button", { name: "Hilfe" })).toHaveFocus();
  });

  it("[M-25] Strg+H öffnet und schließt die Hilfe-Übersicht, nur auf der Fläche", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.keyboard("{Control>}h{/Control}");
    expect(useIntro.getState().intro).toBeUndefined();
    await user.click(screen.getByRole("button", { name: /Leer starten/ }));
    await user.keyboard("{Control>}h{/Control}");
    expect(
      await screen.findByRole("dialog", { name: "Hilfe-Übersicht" }),
    ).toBeInTheDocument();
    await user.keyboard("{Control>}h{/Control}");
    expect(
      screen.queryByRole("dialog", { name: "Hilfe-Übersicht" }),
    ).toBeNull();
  });
});

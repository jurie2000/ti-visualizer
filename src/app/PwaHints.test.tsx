import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "fake-indexeddb/auto";
import { clear } from "idb-keyval";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePwa, watchInstall } from "../store";
import { ToastProvider } from "../ui/Toast";
import { InstallHint, UpdateHint } from "./PwaHints";

const media = (standalone: boolean) => {
  vi.stubGlobal("matchMedia", () => ({ matches: standalone }));
};
const setStandalone = (value: boolean) => {
  Object.defineProperty(navigator, "standalone", { configurable: true, value });
};
const offer = () => {
  const prompt = vi.fn(() => Promise.resolve());
  act(() => {
    window.dispatchEvent(
      Object.assign(new Event("beforeinstallprompt"), { prompt }),
    );
  });
  return prompt;
};

describe("Hinweis zum Installieren (#530)", () => {
  beforeEach(async () => {
    await clear();
    usePwa.setState({ install: undefined });
    media(false);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "standalone");
    Reflect.deleteProperty(window, "__TAURI_INTERNALS__");
    Reflect.deleteProperty(navigator, "storage");
  });

  it("Chrome und Edge: der Knopf öffnet die Installation des Browsers", async () => {
    watchInstall();
    render(<InstallHint />);
    const prompt = offer();
    await userEvent.click(
      await screen.findByRole("button", { name: "Installieren" }),
    );
    expect(prompt).toHaveBeenCalledOnce();
    expect(screen.queryByRole("complementary")).toBeNull();
  });

  it("iPhone und iPad: zeigt die Anleitung, nach dem Schließen bleibt sie weg", async () => {
    setStandalone(false);
    watchInstall();
    const { unmount } = render(<InstallHint />);
    expect(await screen.findByText(/Zum Home-Bildschirm/)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Verstanden" }));
    unmount();

    watchInstall();
    render(<InstallHint />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("complementary")).toBeNull();
  });

  it("fehlt in der installierten App, dort bleibt der Speicher dauerhaft", () => {
    const persist = vi.fn(() => Promise.resolve(true));
    Object.defineProperty(navigator, "storage", {
      configurable: true,
      value: { persist },
    });
    media(true);
    setStandalone(true);
    watchInstall();
    expect(persist).toHaveBeenCalledOnce();
    expect(usePwa.getState().install).toBeUndefined();
  });

  it("fehlt in den Tauri-Apps", async () => {
    Object.assign(window, { __TAURI_INTERNALS__: {} });
    setStandalone(false);
    watchInstall();
    await new Promise((r) => setTimeout(r, 20));
    expect(usePwa.getState().install).toBeUndefined();
  });
});

describe("Meldungen der App (#529)", () => {
  it("meldet Offline-Bereitschaft und eine neue Version, „Später“ schließt sie", async () => {
    usePwa.setState({ offlineReady: false, update: undefined });
    render(
      <ToastProvider>
        <UpdateHint />
      </ToastProvider>,
    );
    const update = vi.fn();
    act(() => {
      usePwa.setState({ offlineReady: true, update });
    });
    expect(screen.getByText(/^Offline bereit/)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Später" }));
    expect(screen.queryByText("Neue Version verfügbar.")).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });
});

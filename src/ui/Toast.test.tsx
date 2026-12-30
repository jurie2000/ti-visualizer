import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { ToastProvider, useToast } from "./Toast";

function Trigger() {
  const { show } = useToast();
  return (
    <>
      <button
        onClick={() => {
          show("Hallo");
        }}
      >
        los
      </button>
      <button
        onClick={() => {
          show("Kaputt", "error");
        }}
      >
        fehler
      </button>
      {["eins", "zwei"].map((t) => (
        <button
          key={t}
          onClick={() => {
            show(`Verbunden: ${t}`, "done");
          }}
        >
          {t}
        </button>
      ))}
    </>
  );
}

function setup() {
  render(
    <ToastProvider>
      <Trigger />
    </ToastProvider>,
  );
}

describe("Toast", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("[#586] zeigt dieselbe Meldung nur einmal", () => {
    setup();
    fireEvent.click(screen.getByText("fehler"));
    fireEvent.click(screen.getByText("fehler"));
    expect(screen.getAllByText("Kaputt")).toHaveLength(1);
  });

  it("zeigt eine Meldung in einer Live-Region", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "los" }));
    expect(screen.getByRole("status")).toHaveTextContent("Hallo");
  });

  it("Info verschwindet nach 5 s", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "los" }));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByText("Hallo")).toBeNull();
  });

  it("Fehler bleibt nach 5 s und verschwindet nach 10 s", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "fehler" }));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText("Kaputt")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByText("Kaputt")).toBeNull();
  });

  it("Knopf „Meldung ausblenden“ entfernt die Meldung", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "fehler" }));
    fireEvent.click(screen.getByRole("button", { name: "Meldung ausblenden" }));
    expect(screen.queryByText("Kaputt")).toBeNull();
  });

  it("Schließen lässt andere Meldungen bis zu ihrer eigenen Zeit stehen", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "fehler" }));
    fireEvent.click(screen.getByRole("button", { name: "Meldung ausblenden" }));
    fireEvent.click(screen.getByRole("button", { name: "fehler" }));
    act(() => {
      vi.advanceTimersByTime(9000);
    });
    expect(screen.getByText("Kaputt")).toBeInTheDocument();
  });

  it("eine Bestätigung ersetzt die vorige, Fehler und Hinweise bleiben (#439)", () => {
    setup();
    for (const name of ["fehler", "los", "eins", "zwei"])
      fireEvent.click(screen.getByRole("button", { name }));
    expect(
      [...screen.getByRole("status").children].map((t) => t.textContent),
    ).toEqual(["Kaputt", "Hallo", "Verbunden: zwei"]);
  });

  it("räumt offene Timer beim Entfernen auf (#381)", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "los" }));
    fireEvent.click(screen.getByRole("button", { name: "fehler" }));
    expect(vi.getTimerCount()).toBe(2);
    cleanup();
    expect(vi.getTimerCount()).toBe(0);
  });
});

import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  emptyTopology,
  openShared,
  useCatalog,
  useTopology,
  useUi,
  VIEW_HASH,
} from "../store";
import { ToastProvider } from "../ui/Toast";
import { ShareDialog } from "./ShareDialog";
import { qrCode, qrPicture } from "./qrCode";

const preset = (id: string) => {
  const p = useCatalog.getState().catalog.presets.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p.topology;
};
const press = (name: string | RegExp) =>
  userEvent.click(screen.getByRole("button", { name }));
const link = () => screen.findByLabelText<HTMLInputElement>("Link zum Projekt");
const show = () =>
  render(
    <ToastProvider>
      <ShareDialog />
    </ToastProvider>,
  );

beforeEach(() => {
  useTopology.getState().reset(preset("praxis"));
  useUi.getState().openDialog("share");
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});
afterEach(() => {
  act(() => {
    useUi.getState().openDialog(undefined);
  });
  Reflect.deleteProperty(navigator, "share");
  vi.restoreAllMocks();
});

describe("Teilen-Fenster (H-5)", () => {
  it("zeigt den QR-Code und meldet, wenn das Bild nicht geht", async () => {
    show();
    expect(
      await screen.findByRole("img", { name: "QR-Code zum Projekt" }),
    ).toBeVisible();
    // jsdom kann nicht zeichnen
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    await press("Als Bild speichern");
    expect(
      await screen.findByText("Das Bild ließ sich nicht speichern."),
    ).toBeVisible();
  });

  it("Name, Ablauf und Darstellung stehen im Link", async () => {
    show();
    const name = screen.getByLabelText("Name des Projekts");
    await userEvent.clear(name);
    await userEvent.type(name, "Praxis Müller");
    await press("Link");
    expect(useTopology.getState().topology.name).toBe("Praxis Müller");
    await userEvent.click(screen.getByLabelText("Startet mit"));
    await userEvent.click(
      screen.getByRole("option", { name: /^eAU ausstellen/ }),
    );
    await press("3D");
    const input = await link();
    await vi.waitFor(async () => {
      const r = await openShared(input.value.split(VIEW_HASH)[1] ?? "");
      expect(r).toMatchObject({
        view: { start: { action: "eau-senden" }, space: true },
      });
    });
    expect(useTopology.getState().topology.name).toBe("Praxis Müller");
  });

  it("kopiert und sendet den Link", async () => {
    const user = userEvent.setup();
    const share = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: share,
    });
    show();
    await user.click(screen.getByRole("button", { name: "Link" }));
    const { value } = await link();
    await user.click(screen.getByRole("button", { name: "Link kopieren" }));
    expect(await navigator.clipboard.readText()).toBe(value);
    await user.click(screen.getByRole("button", { name: "Senden" }));
    expect(share).toHaveBeenCalledWith({
      title: preset("praxis").name,
      url: value,
    });
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error());
    await user.click(screen.getByRole("button", { name: "Link kopieren" }));
    expect(await screen.findByText(/Kopieren ist hier gesperrt/)).toBeVisible();
  });

  it("speichert die Datei", async () => {
    show();
    await press("Datei");
    await press("Datei speichern");
    expect(await screen.findByText(/^Datei gespeichert: /)).toBeVisible();
  });

  it("bietet ohne Geräte nichts an, ohne Ablauf nur das Ansehen", async () => {
    useTopology.getState().reset(emptyTopology());
    show();
    expect(screen.getByText(/noch nichts zu teilen/)).toBeVisible();
    act(() => {
      useTopology.getState().addNode("pc", { x: 0, y: 0 });
    });
    expect(
      await screen.findByText(/Noch ist kein Ablauf möglich/),
    ).toBeVisible();
  });
});

describe("QR-Code (H-6)", () => {
  it("ist zu groß, wenn die Ziffern nicht mehr passen", () => {
    expect(qrCode("https://x/#", ["1".repeat(8000)])).toBeUndefined();
  });

  it("wird als Bild mit acht Pixeln je Modul gezeichnet", async () => {
    vi.stubGlobal("Path2D", vi.fn());
    const ctx = { fillRect: vi.fn(), scale: vi.fn(), fill: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      ctx as unknown as null,
    );
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, "toBlob");
    toBlob.mockImplementation((cb) => {
      cb(new Blob(["x"]));
    });
    await expect(qrPicture({ size: 10, path: "" })).resolves.toBeInstanceOf(
      Blob,
    );
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 80, 80);
    toBlob.mockImplementation((cb) => {
      cb(null);
    });
    await expect(qrPicture({ size: 10, path: "" })).rejects.toThrow(
      "Bild fehlt",
    );
    vi.unstubAllGlobals();
  });
});

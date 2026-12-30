import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  emptyTopology,
  hasUnsaved,
  openShared,
  useCatalog,
  useFile,
  useSettings,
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
const press = (name: string | RegExp, role = "button") =>
  userEvent.click(screen.getByRole(role, { name }));
const link = () => screen.findByLabelText<HTMLInputElement>("Link zum Projekt");
const show = () =>
  render(
    <ToastProvider>
      <ShareDialog />
    </ToastProvider>,
  );

beforeEach(() => {
  localStorage.clear();
  useSettings.getState().set({ saveSettingsWithFile: false });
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
    await userEvent.paste("Praxis Müller");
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
    useFile.getState().markSaved(preset("apotheke"), null);
    show();
    await press("Datei");
    await press("Datei speichern");
    expect(await screen.findByText(/^Datei gespeichert: /)).toBeVisible();
    expect(hasUnsaved()).toBe(false);
  });

  it("speichert die Einstellungen nur mit Häkchen mit", async () => {
    show();
    await press("Datei");
    const box = screen.getByRole("checkbox", {
      name: "Einstellungen mitspeichern",
    });
    expect(box).not.toBeChecked();
    await press("Einstellungen mitspeichern", "checkbox");
    expect(useSettings.getState().saveSettingsWithFile).toBe(true);
  });

  it("beginnt nach Strg+S beim Reiter „Datei“", () => {
    show();
    act(() => {
      useUi.getState().openDialog("share-file");
    });
    expect(
      screen.getByRole("button", { name: "Datei speichern" }),
    ).toBeVisible();
  });

  it("bietet ohne Geräte nichts an, ohne Ablauf nur das Ansehen", async () => {
    useTopology.getState().reset(emptyTopology());
    useFile.getState().markSaved(useTopology.getState().topology, null);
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

  it("trägt das Logo, solange die Fehlerkorrektur es ausgleicht (#591)", () => {
    expect(qrCode("https://x/#", ["1".repeat(3000)])?.icon).toBeDefined();
    // Passt nur ohne Fehlerkorrektur M in einen Code
    const full = qrCode("https://x/#", ["1".repeat(6500)]);
    expect(full).toBeDefined();
    expect(full?.icon).toBeUndefined();
  });

  it("wird als Karte mit gekürztem Namen gespeichert (#591)", async () => {
    vi.stubGlobal("Path2D", vi.fn());
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { load: () => Promise.reject(new Error("offline")) },
    });
    const calls = ["beginPath", "roundRect", "fill", "stroke", "save"];
    calls.push("restore", "translate", "scale");
    const fillText = vi.fn();
    const ctx = {
      ...Object.fromEntries(calls.map((c) => [c, vi.fn()])),
      fillText,
      measureText: (t: string) => ({ width: t.length * 50 }),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      ctx as unknown as null,
    );
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, "toBlob");
    toBlob.mockImplementation((cb) => {
      cb(new Blob(["x"]));
    });
    const code = qrCode("https://x/#", ["1".repeat(100)]);
    if (!code) throw new Error("zu groß");

    await expect(qrPicture(code, "Praxis")).resolves.toBeInstanceOf(Blob);
    expect(fillText).toHaveBeenCalledWith(
      "Praxis",
      expect.any(Number),
      expect.any(Number),
    );
    await qrPicture(code, "Medizinisches Versorgungszentrum am Marktplatz");
    expect(fillText).toHaveBeenCalledWith(
      expect.stringMatching(/^Med.*…$/),
      expect.any(Number),
      expect.any(Number),
    );

    toBlob.mockImplementation((cb) => {
      cb(null);
    });
    await expect(qrPicture(code, "Praxis")).rejects.toThrow("Bild fehlt");
    Reflect.deleteProperty(document, "fonts");
    vi.unstubAllGlobals();
  });
});

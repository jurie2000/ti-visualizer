import { expect, test, type Page } from "@playwright/test";
import { öffneKarteStecken, öffnePalette } from "./leisten";

const preset = (page: Page) =>
  page.getByRole("button", { name: /^Arztpraxis Dr/ }).click();
const hinweis = (page: Page) =>
  page.getByRole("note").filter({ hasText: "größere Bildschirme" });
const keinSeitenScroll = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  );

test.describe("responsive", { tag: "@responsive" }, () => {
  test("Tablet 1024 px: Palette und Details als Überlagerung", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto("./");
    await preset(page);
    await page.getByRole("button", { name: "Erweitert" }).click();
    const palette = page.getByRole("complementary", { name: "Palette" });
    const detail = page.getByRole("complementary", { name: "Detailpanel" });
    await expect(palette).toBeHidden();
    await expect(detail).toBeHidden();
    await expect(hinweis(page)).toBeHidden();

    const knopf = page.getByRole("button", { name: "Palette", exact: true });
    await knopf.click();
    await expect(palette).toBeVisible();
    await expect(knopf).toHaveAttribute("aria-expanded", "true");
    // Überlagerung: die Fläche behält ihre volle Breite
    const fläche = await page.locator(".tiv-canvas").boundingBox();
    expect(fläche?.width).toBeGreaterThan(900);

    // Gerät hinzufügen schließt die Überlagerung
    const vorher = await page.locator(".react-flow__node").count();
    await palette.getByRole("button", { name: /Switch hinzufügen$/ }).click();
    await expect(page.locator(".react-flow__node")).toHaveCount(vorher + 1);
    await expect(palette).toBeHidden();

    await page.getByRole("button", { name: "Details" }).click();
    await expect(detail).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(detail).toBeHidden();
    await expect(page.getByRole("button", { name: "Details" })).toBeFocused();
  });

  test("Aktionsfenster liegt über dem Detailpanel (#425)", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("./");
    await preset(page);
    const pc = page.locator('.react-flow__node[data-id="pc1"]');
    await pc.press("Enter");
    await expect(
      page.getByRole("complementary", { name: "Detailpanel" }),
    ).toBeVisible();
    await pc.press("Shift+F10");
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    const oben = await menu.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const treffer = document.elementFromPoint(
        r.right - 20,
        r.top + r.height / 2,
      );
      return el.contains(treffer);
    });
    expect(oben).toBe(true);
  });

  test("„Karte stecken“ dunkelt die ganze Seite gleichmäßig ab (#436)", async ({
    page,
  }) => {
    await page.goto("./");
    await preset(page);
    await öffneKarteStecken(
      page,
      page.locator('.react-flow__node[data-id="kt1"]'),
    );
    const hintergrund = await page
      .getByRole("dialog", { name: "Karte stecken" })
      .evaluate((el) => {
        const { backgroundColor, backgroundImage } = getComputedStyle(
          el,
          "::backdrop",
        );
        return { backgroundColor, backgroundImage };
      });
    expect(hintergrund).toEqual({
      backgroundColor: "rgba(32, 30, 29, 0.38)",
      backgroundImage: "none",
    });
  });

  test("Kopfleiste 1024 px: Knöpfe erreichbar, kein Seitenscroll", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto("./");
    await preset(page);
    await expect(page.getByRole("button", { name: "Speichern" })).toBeVisible();
    expect(await keinSeitenScroll(page)).toBe(true);
  });

  test("Breite 600 px: Hinweis, Presets und Datei ansehbar", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 600, height: 800 });
    await page.goto("./");
    await expect(hinweis(page)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^Arztpraxis Dr/ }),
    ).toBeVisible();
    expect(await keinSeitenScroll(page)).toBe(true);
    await preset(page);
    await expect(page.locator(".react-flow__node").first()).toBeVisible();
    expect(await keinSeitenScroll(page)).toBe(true);
    // Datei öffnen ist bedienbar: Dialog erreichbar, Datei wird geladen
    await page
      .getByRole("button", { name: "TI Visualizer, zur Startansicht" })
      .click();
    await page
      .getByRole("button", { name: /Topologie aus Datei öffnen/ })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.locator("input[type=file]").setInputFiles({
      name: "leer.tiv.json",
      mimeType: "application/json",
      buffer: Buffer.from("{}"),
    });
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(await keinSeitenScroll(page)).toBe(true);
  });

  test("Ablauf der Simulation endet neben dem Detailpanel (#446)", async ({
    page,
  }) => {
    await page.goto("./");
    await preset(page);
    const pc = page.locator('.react-flow__node[data-id="pc1"]');
    const seite = page.locator(".tiv-side--right");
    const starte = async () => {
      await pc.press("Enter");
      await expect(seite).toHaveAttribute("data-open", "true");
      await pc.press("Shift+F10");
      await page
        .getByRole("menuitem", { name: /^E-Rezept ausstellen/ })
        .click();
    };
    await starte();
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
    await expect(seite).toHaveAttribute("data-open", "false");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Schließen", exact: true }).click();

    await seite.getByRole("button", { name: "Details" }).hover();
    await page.getByRole("button", { name: "Detailpanel anheften" }).click();
    await starte();
    const schritte = await page
      .getByRole("list", { name: "Schritte" })
      .boundingBox();
    const panel = await page.locator(".tiv-detail").boundingBox();
    if (!schritte || !panel) throw new Error("Ablauf oder Panel fehlt");
    expect(schritte.x + schritte.width).toBeLessThanOrEqual(panel.x);
  });

  test("Breite 1280 px: feste Spalten, kein Hinweis", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("./");
    await preset(page);
    // Schienen mit 56 px, Panels klappen erst bei Hover auf (T-711)
    for (const seite of ["left", "right"]) {
      const schiene = await page.locator(`.tiv-side--${seite}`).boundingBox();
      expect(schiene?.width).toBe(56);
    }
    await expect(
      page.getByRole("complementary", { name: "Palette" }),
    ).toBeHidden();
    await öffnePalette(page);
    await expect(hinweis(page)).toBeHidden();
    // Die Arbeitsfläche füllt die Resthöhe zwischen Kopfleiste und Fußzeile
    const [kopf, fläche, fuß] = await Promise.all([
      page.locator(".tiv-header").boundingBox(),
      page.locator(".tiv-main").boundingBox(),
      page.locator(".tiv-footer").boundingBox(),
    ]);
    expect(fläche?.y).toBeCloseTo((kopf?.y ?? 0) + (kopf?.height ?? 0), 0);
    expect((fläche?.y ?? 0) + (fläche?.height ?? 0)).toBeCloseTo(
      fuß?.y ?? 0,
      0,
    );
    expect(fläche?.height).toBeGreaterThan(500);
  });
});

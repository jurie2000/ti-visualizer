import { expect, test, type Page } from "@playwright/test";
import { öffneDetails, öffneKarteStecken, öffnePalette } from "./leisten";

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

    await page.getByRole("button", { name: "Auswahl" }).click();
    await expect(detail).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(detail).toBeHidden();
    await expect(page.getByRole("button", { name: "Auswahl" })).toBeFocused();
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

  test("Ablauf der Simulation steht frei unter dem Detailpanel (#446)", async ({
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

    await öffneDetails(page);
    await page.getByRole("button", { name: "Detailpanel anheften" }).click();
    await starte();
    const schritte = await page
      .getByRole("list", { name: "Schritte" })
      .boundingBox();
    const panel = await page.locator(".tiv-detail").boundingBox();
    if (!schritte || !panel) throw new Error("Ablauf oder Panel fehlt");
    expect(panel.y + panel.height).toBeLessThanOrEqual(schritte.y);
  });

  test("[M-15] Leiste und Karte laufen nur aus, wenn noch Inhalt folgt", async ({
    page,
  }) => {
    const leiste = page.locator(".tiv-side--left .tiv-rail");
    const leisteAus = () =>
      leiste.evaluate((el) => getComputedStyle(el, "::after").opacity);
    const karte = page.locator(".tiv-side--left .tiv-card__body");
    const auslauf = () =>
      karte.evaluate((el) =>
        getComputedStyle(el).getPropertyValue("--tiv-fade"),
      );

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("./");
    await preset(page);
    await expect.poll(leisteAus).toBe("0");
    await leiste.getByRole("button", { name: "Software", exact: true }).click();
    await expect.poll(auslauf).toBe("0px");
    await leiste.getByRole("button", { name: "Alle", exact: true }).click();
    await expect.poll(auslauf).toBe("64px");
    await karte.evaluate((el) => {
      el.scrollTo(0, el.scrollHeight);
    });
    await expect.poll(auslauf).toBe("0px");

    await page.setViewportSize({ width: 1280, height: 560 });
    await expect.poll(leisteAus).toBe("1");
  });

  test("[M-15] Breite 1280 px: Inseln über der ganzen Fläche, kein Hinweis", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("./");
    await preset(page);
    // Schienen mit 84 px, Panels öffnen erst auf Klick (T-711, M-1)
    for (const seite of ["left", "right"]) {
      const schiene = await page.locator(`.tiv-side--${seite}`).boundingBox();
      expect(schiene?.width).toBe(84);
    }
    await expect(
      page.getByRole("complementary", { name: "Palette" }),
    ).toBeHidden();
    await öffnePalette(page);
    await expect(hinweis(page)).toBeHidden();
    const box = async (sel: string) => {
      const b = await page.locator(sel).first().boundingBox();
      if (!b) throw new Error(`${sel} fehlt`);
      return b;
    };
    const fläche = () => box(".tiv-main .react-flow");
    expect(await fläche()).toEqual({ x: 0, y: 0, width: 1280, height: 800 });
    // Angeheftet bleibt die Karte offen und schiebt nichts zur Seite
    await page.getByRole("button", { name: "Palette anheften" }).click();
    await page
      .locator(".react-flow__pane")
      .click({ position: { x: 700, y: 640 } });
    await expect(page.locator(".tiv-palette")).toBeVisible();
    expect(await fläche()).toEqual({ x: 0, y: 0, width: 1280, height: 800 });
    // „Übersicht“ lässt kein Gerät unter den Inseln
    await page.getByRole("button", { name: "Übersicht" }).click();
    const [links, rechts, kopf, fuß] = await Promise.all(
      [
        ".tiv-side--left .tiv-rail",
        ".tiv-side--right .tiv-rail",
        ".tiv-header__actions",
        ".tiv-zoom__bar",
      ].map(box),
    );
    if (!links || !rechts || !kopf || !fuß) throw new Error("Insel fehlt");
    await expect(async () => {
      for (const g of await page.locator(".react-flow__node-device").all()) {
        const b = await g.boundingBox();
        if (!b) throw new Error("Gerät fehlt");
        expect(b.x).toBeGreaterThan(links.x + links.width);
        expect(b.x + b.width).toBeLessThan(rechts.x);
        expect(b.y).toBeGreaterThan(kopf.y + kopf.height);
        expect(b.y + b.height).toBeLessThan(fuß.y);
      }
    }).toPass({ timeout: 5000 });
  });

  test("[M-3] Minimap nur beim Verschieben und Zoomen", async ({ page }) => {
    await page.goto("./");
    await preset(page);
    const karte = page.locator(".react-flow__minimap");
    await expect(karte).toBeHidden();
    await page.mouse.move(700, 640);
    await page.mouse.down();
    await page.mouse.move(740, 600, { steps: 4 });
    await expect(karte).toBeVisible();
    await page.mouse.up();
    await expect(karte).toBeHidden({ timeout: 4000 });
  });
});

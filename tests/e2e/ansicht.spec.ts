import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const öffne = async (page: Page, name: RegExp) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Beispiel ansehen" }).tap();
  await page.getByRole("button", { name }).tap();
  await expect(page.locator(".tiv-viewer__bar")).toBeVisible();
};
const schritt = (page: Page) => page.locator(".tiv-viewer__step");

test.describe("ansicht", { tag: "@ansicht" }, () => {
  test("[H-8] Handy: Startseite rät vom Modellieren ab, Editor nur nach dem Hinweis (#581)", async ({
    page,
  }) => {
    await page.goto("./");
    await expect(
      page.getByText(/^Auf dem Handy nicht empfohlen/),
    ).toBeVisible();
    await page.getByRole("button", { name: "Trotzdem modellieren" }).tap();
    const hinweis = page.getByRole("dialog");
    await expect(hinweis).toContainText("nicht empfohlen");
    await hinweis.getByRole("button", { name: "Nur ansehen" }).tap();
    await expect(hinweis).toBeHidden();
    await page.getByRole("button", { name: "Trotzdem modellieren" }).tap();
    await hinweis.getByRole("button", { name: "Trotzdem modellieren" }).tap();
    await expect(
      page.getByRole("heading", { name: "Womit möchtest du beginnen?" }),
    ).toBeVisible();

    // Zurück in die Ansicht, mit dem eigenen Projekt
    await page.getByRole("button", { name: /^Arztpraxis Dr/ }).tap();
    await page.getByRole("button", { name: "Weitere Einstellungen" }).tap();
    await page.getByRole("button", { name: "Nur ansehen" }).tap();
    await expect(page.locator(".tiv-viewer__bar")).toBeVisible();
    await expect(page.locator('[data-id="pc1"]')).toBeVisible();
  });

  test("[H-4] „Übersicht“ zeigt beim Abspielen alles, „Paket folgen“ kehrt zurück (#578)", async ({
    page,
  }) => {
    await öffne(page, /^Arztpraxis Dr/);
    const pc = page.locator('.react-flow__node[data-id="pc1"]');
    const breite = async () => (await pc.boundingBox())?.width ?? 0;
    await page.getByRole("button", { name: /^Abspielen: / }).tap();
    await expect.poll(breite).toBeGreaterThan(80);
    await page.getByRole("button", { name: "Übersicht" }).tap();
    await expect.poll(breite).toBeLessThan(50);
    await page.getByRole("button", { name: "Paket folgen" }).tap();
    await expect.poll(breite).toBeGreaterThan(80);
  });

  test("[H-3, H-4] Ablauf in 2D: das Paket bleibt beim Abspielen im Bild (#578)", async ({
    page,
  }) => {
    await öffne(page, /^Arztpraxis Dr/);
    await page.getByRole("button", { name: "E-Rezept ausstellen" }).tap();
    await expect(schritt(page)).toBeVisible();
    // Die Ansicht holt das Paket erst ein
    await page.waitForTimeout(1000);
    const anteil = await page.evaluate(
      () =>
        new Promise<number>((done) => {
          let drin = 0;
          let alle = 0;
          const beginn = performance.now();
          const messen = () => {
            const box = document
              .querySelector(".tiv-packet")
              ?.getBoundingClientRect();
            if (box) {
              alle++;
              if (
                box.left >= 0 &&
                box.right <= innerWidth &&
                box.top >= 0 &&
                box.bottom <=
                  (document
                    .querySelector(".tiv-viewer__bar")
                    ?.getBoundingClientRect().top ?? 0)
              )
                drin++;
            }
            if (performance.now() - beginn < 6000)
              requestAnimationFrame(messen);
            else done(alle ? drin / alle : 0);
          };
          messen();
        }),
    );
    expect(anteil).toBeGreaterThan(0.9);
    await page.getByRole("button", { name: "Pause" }).tap();
    await expect(page.getByRole("button", { name: "Abspielen" })).toBeVisible();
    const vorher = await schritt(page).textContent();
    await page.getByRole("button", { name: "Nächster Schritt" }).tap();
    await expect(schritt(page)).not.toHaveText(vorher ?? "");
  });

  test("[H-1] nichts lässt sich verändern oder auswählen (#578)", async ({
    page,
  }) => {
    await öffne(page, /^Arztpraxis Dr/);
    const pc = page.locator('.react-flow__node[data-id="pc1"]');
    const lage = () => pc.evaluate((el) => (el as HTMLElement).style.transform);
    const vorher = await lage();
    const box = await pc.boundingBox();
    if (!box) throw new Error("PC fehlt");
    await page.mouse.move(box.x + 5, box.y + 5);
    await page.mouse.down();
    await page.mouse.move(box.x + 80, box.y + 60, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.press("Delete");
    expect(await lage()).toBe(vorher);
    await expect(page.locator(".react-flow__node.selected")).toHaveCount(0);
    await expect(page.locator(".tiv-side, .tiv-header")).toHaveCount(0);
  });

  test("[H-3] Klinikum beginnt in 3D mit dem Szenario (#578)", async ({
    page,
  }) => {
    await öffne(page, /^Klinikum/);
    await expect(page.getByRole("img", { name: /^3D-Ansicht/ })).toBeVisible();
    await page.getByRole("button", { name: "Abspielen: Notaufnahme" }).tap();
    await expect(page.getByText("Kapitel 1 von 8")).toBeVisible();
    // Überspringt nur den Weg, nicht das Kapitel
    await page.getByRole("button", { name: "Nächster Schritt" }).tap();
    await expect(page.getByText(/^Kapitel 2 von 8/)).toBeVisible();
    await page.getByRole("button", { name: "Nächster Schritt" }).tap();
    await expect(page.getByText(/^Kapitel 2 von 8 · /)).toBeVisible();
  });

  test("Startseite, Liste und Ansicht ohne Axe-Verstöße", async ({ page }) => {
    const prüfe = async () => {
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(violations).toEqual([]);
    };
    await page.goto("./");
    await prüfe();
    await öffne(page, /^Arztpraxis Dr/);
    await prüfe();
    await page.getByRole("button", { name: "Alle Abläufe" }).tap();
    await prüfe();
  });
});

test.describe("teilen", { tag: "@ansicht" }, () => {
  test.use({
    viewport: { width: 1280, height: 800 },
    isMobile: false,
    hasTouch: false,
  });

  test("[H-5, H-7] Link öffnet die Ansicht, „Zurück“ bringt den eigenen Stand wieder (#579, #580)", async ({
    page,
  }) => {
    await page.goto("./");
    await page.getByRole("button", { name: /^Arztpraxis Dr/ }).click();
    await page.locator('.react-flow__node[data-id="kk1"]').click();
    await page.keyboard.press("Delete");
    await expect(page.locator('[data-id="kk1"]')).toHaveCount(0);

    await page.getByRole("button", { name: "Teilen" }).click();
    await expect(page.getByRole("img", { name: "QR-Code" })).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(violations).toEqual([]);
    await page.getByRole("button", { name: "Link", exact: true }).click();
    const link = await page.getByLabel("Link zum Projekt").inputValue();
    expect(link).toMatch(
      /^https:\/\/jurie2000\.github\.io\/ti-visualizer\/#\/ansehen\/1\./,
    );
    await page.getByRole("button", { name: "Dialog schließen" }).click();

    await page.evaluate((hash) => {
      location.hash = hash;
    }, new URL(link).hash);
    await expect(page.locator(".tiv-viewer__bar")).toBeVisible();
    await expect(page.locator('[data-id="pc1"]')).toBeVisible();
    await expect(page.locator('[data-id="kk1"]')).toHaveCount(0);

    await page.goBack();
    await expect(page.locator(".tiv-header")).toBeVisible();
    await expect(page.locator('[data-id="pc1"]')).toBeVisible();
    await expect(page.locator('[data-id="kk1"]')).toHaveCount(0);
  });

  test("[H-7] kaputter Link zeigt eine Meldung (#579)", async ({ page }) => {
    await page.goto("./#/ansehen/1.kaputt");
    await expect(page.getByRole("alert")).toContainText("beschädigt");
    await page.getByRole("link", { name: "Zur Startseite" }).click();
    await expect(
      page.getByRole("heading", { name: "Womit möchtest du beginnen?" }),
    ).toBeVisible();
  });
});

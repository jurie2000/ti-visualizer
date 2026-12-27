import { expect, test, type Page } from "@playwright/test";

const praxis = async (page: Page) => {
  await page.goto("./");
  await page.getByRole("button", { name: /^Arztpraxis Dr/ }).tap();
  // Auf schmalen Bildschirmen ist sie schon eingeklappt
  if ((page.viewportSize()?.width ?? 0) > 1100)
    await page.getByRole("button", { name: "Begleitkarte schließen" }).tap();
};
const pc = (page: Page) => page.locator('.react-flow__node[data-id="pc1"]');

test.describe("touch", { tag: "@touch" }, () => {
  for (const [name, width, height] of [
    ["quer", 1180, 820],
    ["hoch", 820, 1180],
  ] as const)
    test(`[M-8] Tablet ${name}: Aktion startet allein durch Antippen (#527)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await praxis(page);
      await pc(page).tap();
      await page.getByRole("button", { name: "E-Rezept ausstellen" }).tap();
      await expect(
        page.getByRole("group", { name: /^Simulation/ }),
      ).toBeVisible();
      await expect(
        page.getByRole("complementary", { name: "Detailpanel" }),
      ).toBeHidden();
    });

  test("[M-9] Verbinden per Knopf und Antippen des Ziels (#528)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await praxis(page);
    const kanten = page.locator(".react-flow__edge");
    const vorher = await kanten.count();
    await page.locator('.react-flow__node[data-id="rt1"]').tap();
    await page.getByRole("button", { name: "Verbinden", exact: true }).tap();
    await page.keyboard.press("Escape");
    await expect(page.getByText("Verbinden abgebrochen.")).toBeVisible();
    await page.locator('.react-flow__node[data-id="rt1"]').tap();
    await page.getByRole("button", { name: "Verbinden", exact: true }).tap();
    await expect(
      page.getByRole("complementary", { name: "Detailpanel" }),
    ).toBeHidden();
    await page.locator('.react-flow__node[data-id="sw1"]').tap();
    await expect(kanten).toHaveCount(vorher + 1);
  });

  test("[M-10] Knöpfe sind mindestens 44 px groß (#528)", async ({ page }) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await praxis(page);
    await pc(page).tap();
    await expect(
      page.getByRole("button", { name: "E-Rezept ausstellen" }),
    ).toBeVisible();
    const klein = await page.locator("button:visible").evaluateAll((all) =>
      all
        .map((b) => ({
          name: b.getAttribute("aria-label") ?? b.textContent,
          r: b.getBoundingClientRect(),
        }))
        .filter(({ r }) => r.width < 43.5 || r.height < 43.5)
        .map(({ name }) => name),
    );
    expect(klein).toEqual([]);
  });

  test("[M-11] Handy: nichts verdeckt sich, eine Aktion läuft bis zum Ende (#531)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await praxis(page);
    const kopf = await page.locator(".tiv-header").boundingBox();
    expect(kopf?.height).toBeLessThan(70);

    // In der Mitte jedes sichtbaren Knopfs liegt der Knopf selbst
    const verdeckt = () =>
      page.locator(".tiv-shell button:visible").evaluateAll((all) =>
        all
          .filter((b) => {
            const r = b.getBoundingClientRect();
            const hit = document.elementFromPoint(
              r.x + r.width / 2,
              r.y + r.height / 2,
            );
            return !b.contains(hit);
          })
          .map((b) => b.getAttribute("aria-label") ?? b.textContent),
      );
    expect(await verdeckt()).toEqual([]);

    const mehr = page.getByRole("button", { name: "Weitere Einstellungen" });
    await mehr.tap();
    await page.getByRole("button", { name: "Erweitert" }).tap();
    await expect(page.getByRole("button", { name: "Dunkel" })).toBeVisible();
    await page.getByRole("button", { name: "Einfach" }).tap();
    await mehr.tap();
    await expect(page.getByRole("button", { name: "Dunkel" })).toBeHidden();

    await pc(page).tap();
    const panel = page.getByRole("complementary", { name: "Detailpanel" });
    await expect(panel).toBeVisible();
    const fläche = await panel.boundingBox();
    expect(fläche?.width).toBe(390);
    expect(fläche?.y).toBeGreaterThan(250);
    await page.getByRole("button", { name: "E-Rezept ausstellen" }).tap();
    await expect(panel).toBeHidden();
    const weiter = page.getByRole("button", { name: "Schritt", exact: true });
    await page.getByRole("button", { name: "Pause" }).tap();
    while (await weiter.isEnabled()) await weiter.tap();
    await expect(
      page.getByText("Alle 10 Schritte abgeschlossen"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Schließen", exact: true }).tap();
    await expect(
      page.getByRole("button", { name: "Palette", exact: true }),
    ).toBeVisible();
  });
});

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
});

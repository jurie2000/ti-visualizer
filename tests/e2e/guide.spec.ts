import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { starteAktion } from "./leisten";

const karte = (page: Page) =>
  page.getByRole("region", { name: "Begleitkarte" });

test.describe("Begleitkarte (#363)", { tag: "@guide" }, () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("./");
    await page.getByRole("button", { name: /^Arztpraxis Dr/ }).click();
    await page.getByRole("button", { name: /^Begleitkarte ·/ }).click();
    await expect(karte(page)).toBeVisible();
  });

  test("Aktion abspielen hakt ab, die Karte verdeckt den Player nicht", async ({
    page,
  }) => {
    await starteAktion(page, "pc1", "E-Rezept ausstellen");
    const spieler = page.getByRole("group", { name: /^Simulation/ });
    await expect(spieler).toBeVisible();
    const k = await karte(page).boundingBox();
    const s = await spieler.boundingBox();
    if (!k || !s) throw new Error("Karte oder Player nicht sichtbar");
    expect(k.y + k.height).toBeLessThanOrEqual(s.y);

    await page.getByRole("button", { name: "Pause" }).click();
    const titel = await spieler.locator(".tiv-sim__title").innerText();
    const n = Number(/von (\d+)/.exec(titel)?.[1]);
    for (let i = 0; i < n; i++)
      await page.getByRole("button", { name: "Schritt", exact: true }).click();
    await expect(karte(page)).toContainText("1 von 4 erledigt");
  });

  test("liegt nach „Übersicht“ auf keinem Gerät", async ({ page }) => {
    await page.getByRole("button", { name: "Übersicht" }).click();
    const k = await karte(page).boundingBox();
    if (!k) throw new Error("Karte nicht sichtbar");
    for (const g of await page.locator(".react-flow__node-device").all())
      expect((await g.boundingBox())?.x).toBeGreaterThan(k.x + k.width);
  });

  test("Tastatur: einklappen, aufklappen, schließen und über die Leiste öffnen", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Begleitkarte einklappen" }).focus();
    await page.keyboard.press("Enter");
    await expect(karte(page)).toBeHidden();
    await expect(
      page.getByRole("button", { name: /^Begleitkarte · 0 von 4/ }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Begleitkarte schließen" }).focus();
    await page.keyboard.press("Enter");
    await expect(karte(page)).toBeHidden();
    // Das Symbol liegt in der eingeklappten Leiste (M-20)
    await expect(
      page.getByRole("button", { name: "Auswahl und Ansicht" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await page
      .getByRole("button", { name: "Begleitkarte", exact: true })
      .focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("button", { name: "Begleitkarte einklappen" }),
    ).toBeFocused();
  });

  test("„Geräte zeigen“ markiert die Geräte auf der Fläche", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Geräte zeigen" }).click();
    await expect(page.locator(".react-flow__node.selected")).toHaveCount(4);
  });

  test("ohne Axe-Verstöße mit abgehakter Aufgabe", async ({ page }) => {
    await page.locator('.react-flow__node[data-id="kt1"]').focus();
    await page.keyboard.press("Enter");
    await page
      .getByRole("button", { name: /HBA.*(ziehen|entfernen)/i })
      .click();
    await expect(karte(page)).toContainText("1 von 4 erledigt");
    const result = await new AxeBuilder({ page }).analyze();
    expect(result.violations).toEqual([]);
  });
});

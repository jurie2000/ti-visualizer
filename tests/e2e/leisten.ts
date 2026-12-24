import { expect, type Locator, type Page } from "@playwright/test";

const palette = (page: Page) =>
  page.getByRole("complementary", { name: "Palette" });

/**
 * Die Palette ist eine Schiene und klappt erst bei Hover auf (T-711): vor dem
 * Bedienen aufklappen. Der Mauszeiger wird gesetzt statt angeklickt, denn das
 * offene Panel liegt über der Schiene.
 */
export async function öffnePalette(page: Page) {
  const schiene = await page.locator(".tiv-side--left .tiv-rail").boundingBox();
  if (!schiene) throw new Error("Schiene fehlt");
  await page.mouse.move(schiene.x + 28, schiene.y + schiene.height / 2);
  await expect(palette(page)).toBeVisible();
}

/** Mauszeiger auf die Fläche: das offene Panel liegt sonst über Geräten am linken Rand. */
export async function schliessePalette(page: Page) {
  const fläche = await page.locator(".tiv-canvas").boundingBox();
  if (!fläche) throw new Error("Fläche fehlt");
  await page.mouse.move(
    fläche.x + fläche.width / 2,
    fläche.y + fläche.height - 10,
  );
  await expect(palette(page)).toBeHidden({ timeout: 10_000 });
}

/**
 * Vor einem Klick auf die Tutorial-Karte: Zeiger von den Panels weg und ein vom Fokus
 * offen gehaltenes Detailpanel mit Escape schließen (sonst liegt es über der Karte).
 */
export async function räumePanelsAuf(page: Page) {
  const fläche = await page.locator(".tiv-canvas").boundingBox();
  if (!fläche) throw new Error("Fläche fehlt");
  await page.mouse.move(
    fläche.x + fläche.width / 2,
    fläche.y + fläche.height - 10,
  );
  if ((await page.locator(".tiv-detail:focus-within").count()) > 0)
    await page.keyboard.press("Escape");
}

/** Detailpanel per Mauszeiger auf der Schiene aufklappen (klappt beim Hinzufügen nicht von selbst auf, #234). */
export async function öffneDetails(page: Page) {
  const schiene = await page
    .locator(".tiv-side--right .tiv-rail")
    .boundingBox();
  if (!schiene) throw new Error("Schiene fehlt");
  await page.mouse.move(schiene.x + 28, schiene.y + schiene.height / 2);
}

/** Karte stecken über das Detailpanel (T-718): Gerät wählen, Schiene rechts aufklappen, Knopf drücken. */
export async function öffneKarteStecken(page: Page, gerät: Locator) {
  await gerät.click();
  await öffneDetails(page);
  await page
    .getByRole("region", { name: "Gesteckte Karten" })
    .getByRole("button", { name: "Karte stecken" })
    .click();
}

/** Für Tests der Fläche: Begleitkarte weg (#363) und das Preset wieder über die ganze Breite einpassen. */
export async function schliesseBegleitkarte(page: Page) {
  await page.getByRole("button", { name: "Begleitkarte schließen" }).click();
  await page.getByRole("button", { name: "Übersicht" }).click();
}

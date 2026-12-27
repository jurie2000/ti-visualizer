import { expect, type Locator, type Page } from "@playwright/test";

/** Menü einer Leiste öffnen (M-1). Eine neue Auswahl kann es gleichzeitig selbst öffnen, deshalb der zweite Versuch. */
export async function öffneMenü(
  page: Page,
  seite: "left" | "right",
  name: string,
) {
  const symbol = page
    .locator(`.tiv-side--${seite} .tiv-rail`)
    .getByRole("button", { name, exact: true });
  await expect(async () => {
    if ((await symbol.getAttribute("aria-expanded")) !== "true")
      await symbol.click();
    await expect(symbol).toHaveAttribute("aria-expanded", "true", {
      timeout: 400,
    });
  }).toPass({ timeout: 10_000 });
}

export async function öffnePalette(page: Page) {
  await öffneMenü(page, "left", "Alle");
  // Während des Einblendens stimmt die Lage der Geräte noch nicht
  await page
    .locator(".tiv-palette")
    .evaluate((el) =>
      Promise.allSettled(el.getAnimations().map((a) => a.finished)),
    );
}

/** Das offene Panel liegt sonst über Geräten am linken Rand. */
export async function schliessePalette(page: Page) {
  await page
    .locator('.tiv-side--left .tiv-rail__btn[aria-expanded="true"]')
    .click();
  await expect(
    page.getByRole("complementary", { name: "Palette" }),
  ).toBeHidden();
}

/** Vor einem Klick auf die Tutorial-Karte: ein Detailpanel mit Fokus läge darüber. */
export async function räumePanelsAuf(page: Page) {
  if ((await page.locator(".tiv-detail:focus-within").count()) > 0)
    await page.keyboard.press("Escape");
}

/** Menü „Auswahl“, es öffnet beim Hinzufügen nicht von selbst (#234). */
export async function öffneDetails(page: Page) {
  await öffneMenü(page, "right", "Auswahl");
}

/** Wechselt in die 3D-Ansicht und schließt das Menü „Ansicht“ wieder. */
export async function öffne3D(page: Page) {
  await öffneMenü(page, "right", "Ansicht");
  await page.getByRole("button", { name: "3D", exact: true }).click();
  await page
    .locator(".tiv-side--right .tiv-rail")
    .getByRole("button", { name: "Ansicht" })
    .click();
}

/** Karte stecken über das Detailpanel (T-718): Gerät wählen, Menü „Auswahl“ öffnen, Knopf drücken. */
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

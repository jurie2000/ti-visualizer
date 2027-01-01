import { expect, type Locator, type Page } from "@playwright/test";

export const gerät = (page: Page, id: string) =>
  page.locator(`.react-flow__node[data-id="${id}"]`);

/** Der Player der Simulation. */
export const spieler = (page: Page) =>
  page.getByRole("group", { name: /^Simulation/ });

/** Eingeklappt sind die Leisten nur Inseln (M-20). */
export async function klappeAus(page: Page, seite: "left" | "right" = "left") {
  const insel = page.locator(`.tiv-side--${seite} .tiv-island`);
  if (await insel.isVisible()) await insel.click();
}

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
    // Beim Wechsel nach 3D kommt die Leiste „Aktionen“ erst nach
    await klappeAus(page, seite);
    const offen = await symbol.getAttribute("aria-expanded", { timeout: 1000 });
    if (offen !== "true") await symbol.click();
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
  await page.getByRole("button", { name: /^Begleitkarte ·/ }).click();
  await page.getByRole("button", { name: "Begleitkarte schließen" }).click();
  await page.getByRole("button", { name: "Übersicht" }).click();
}

/** Aktion in der Karte „Auswahl“ starten (M-8), der Weg dorthin geht über die Tastatur. */
export async function starteAktion(page: Page, id: string, aktion: string) {
  await gerät(page, id).press("Shift+F10");
  await page.getByRole("menuitem", { name: "Details" }).click();
  await page
    .getByRole("complementary", { name: "Detailpanel" })
    .getByRole("button", { name: aktion, exact: true })
    .click();
}

/** Schritt für Schritt bis „Ablauf beendet“; die Schrittzahl steht im Titel. */
export async function bisZumEnde(page: Page) {
  const titel = spieler(page).locator(".tiv-sim__title");
  const n = Number(/von (\d+)/.exec(await titel.innerText())?.[1]);
  expect(n).toBeGreaterThan(0);
  for (let i = 2; i <= n; i++) {
    await page.getByRole("button", { name: "Schritt", exact: true }).click();
    await expect(titel).toContainText(`Schritt ${String(i)} von`);
  }
  await page.getByRole("button", { name: "Schritt", exact: true }).click();
  await expect(spieler(page)).toContainText("Ablauf beendet.");
}

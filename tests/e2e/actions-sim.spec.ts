import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  schliesseBegleitkarte,
  schliessePalette,
  öffnePalette,
} from "./leisten";

const gerät = (page: Page, id: string) =>
  page.locator(`.react-flow__node[data-id="${id}"]`);
const spieler = (page: Page) =>
  page.getByRole("group", { name: /^Simulation/ });
const eintrag = (page: Page, name: string) =>
  page.getByRole("menuitem", { name: new RegExp(`^${name}`) });
const abgebrochen = "Simulation abgebrochen.";

async function öffne(page: Page, preset: RegExp) {
  await page.getByRole("button", { name: preset }).click();
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
}

async function menüAn(page: Page, id: string) {
  await gerät(page, id).click({ button: "right" });
  await expect(page.getByRole("menu")).toBeVisible();
}

/** Wählt eine Aktion und hält an (Pause), damit der Schritt stehen bleibt. */
async function starte(page: Page, id: string, aktion: string) {
  await menüAn(page, id);
  await eintrag(page, aktion).click();
  await expect(spieler(page)).toBeVisible();
  await page.getByRole("button", { name: "Pause" }).click();
}

/** Schritt für Schritt bis „Ablauf beendet“; die Schrittzahl steht im Titel. */
async function bisZumEnde(page: Page) {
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

/** Wartet, bis das Element stillsteht. */
async function ruht(element: Locator) {
  let vorher = "";
  await expect
    .poll(
      async () => {
        const jetzt = JSON.stringify(await element.boundingBox());
        const still = jetzt === vorher;
        vorher = jetzt;
        return still;
      },
      { intervals: [150] },
    )
    .toBe(true);
}

test.describe("actions-sim", { tag: "@actions-sim" }, () => {
  let verletzungen: string[];

  test.beforeEach(async ({ page }) => {
    verletzungen = [];
    // CSP-Verletzungen (z. B. Inline-Styles in WebKit) und Konsolenfehler
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (e) => {
        console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`);
      });
    });
    // WebKit meldet die harmlose ResizeObserver-Schleife von React Flow als Seitenfehler
    const melde = (text: string) => {
      if (text.startsWith("ResizeObserver loop completed")) return;
      verletzungen.push(text);
    };
    page.on("console", (m) => {
      if (m.type() === "error") melde(m.text());
    });
    page.on("pageerror", (e) => {
      melde(e.message);
    });
    await page.goto("./");
    await öffne(page, /^Arztpraxis Dr/);
  });

  test.afterEach(() => {
    expect(verletzungen, "CSP-Verletzungen und Fehler").toEqual([]);
  });

  test("Kontextmenü: Menütaste öffnet, Pfeile wandern, Esc gibt den Fokus zurück (FR-6)", async ({
    page,
  }) => {
    await gerät(page, "pc1").focus();
    await page.keyboard.press("Shift+F10");
    const menü = page.getByRole("menu");
    await expect(menü).toBeVisible();
    await expect(eintrag(page, "E-Rezept ausstellen")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(
      eintrag(page, "eAU ausstellen und per KIM senden"),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menü).toHaveCount(0);
    await expect(gerät(page, "pc1")).toBeFocused();
    // Rechtsklick zeigt dasselbe Menü
    await menüAn(page, "pc1");
    await expect(eintrag(page, "Ausfall simulieren")).toBeVisible();
  });

  test("ausgegraute Aktion bleibt sichtbar mit Begründung und wird ausführbar (FR-7)", async ({
    page,
  }) => {
    // Das Preset hat ein KIM-Clientmodul (#359); ohne das Gerät ist die Aktion gesperrt
    await gerät(page, "kimcm1").click();
    await page.keyboard.press("Delete");
    await expect(gerät(page, "kimcm1")).toHaveCount(0);

    await menüAn(page, "pc1");
    const kim = eintrag(page, "KIM-Nachricht senden");
    await expect(kim).toHaveAttribute("aria-disabled", "true");
    // nicht nur Farbe: Begründung als Text, dazu ein Symbol
    await expect(kim).toContainText("KIM-Clientmodul fehlt in der Topologie.");
    await expect(kim.locator("svg")).toBeVisible();
    // Playwright wartet sonst auf „enabled“; hier zählt, dass der Klick nichts startet
    await kim.click({ force: true });
    await expect(spieler(page)).toBeHidden();
    await page.keyboard.press("Escape");

    await öffnePalette(page);
    await page
      .getByRole("searchbox", { name: "Geräte suchen" })
      .fill("KIM-Client");
    await page
      .getByRole("button", { name: /KIM-Clientmodul.* hinzufügen$/ })
      .click();
    await schliessePalette(page);
    // Vorhanden, aber ohne Verbindung: weiter gesperrt (#500)
    await menüAn(page, "pc1");
    await expect(kim).toHaveAttribute("aria-disabled", "true");
    await expect(kim).toContainText("gibt es keinen Weg.");
    await page.keyboard.press("Escape");

    for (const id of ["kimcm-1", "pvs1"]) {
      await gerät(page, id).focus();
      await page.keyboard.press("v");
    }
    await expect(page.locator(".tiv-toasts")).toContainText("Verbunden: ");
    await menüAn(page, "pc1");
    await expect(kim).not.toHaveAttribute("aria-disabled", "true");
    // KIM-Mail senden
    await kim.click();
    await expect(spieler(page)).toContainText("KIM-Nachricht senden");
    await bisZumEnde(page);
  });

  // Aktionen aus den Erfolgskriterien der Spec auf dem Preset Arztpraxis;
  // das Einlösen bietet nur das AVS an (actions.json), siehe unten.
  for (const aktion of [
    "E-Rezept ausstellen",
    "Notfalldatensatz schreiben",
    "Medikationsplan erstellen oder aktualisieren",
    "Medikationsplan auslesen",
    "VSDM-Prüfung anstoßen",
  ]) {
    test(`Aktion „${aktion}“ ist am PC ausführbar und im Player sichtbar (FR-6, FR-9)`, async ({
      page,
    }) => {
      await starte(page, "pc1", aktion);
      await expect(spieler(page)).toHaveAccessibleName(`Simulation: ${aktion}`);
      await expect(page.locator(".is-sim").first()).toBeVisible();
      await bisZumEnde(page);
    });
  }

  test("E-Rezept einlösen ist am PC der Apotheke ausführbar (FR-6)", async ({
    page,
  }) => {
    await page
      .getByRole("button", { name: "TI Visualizer, zur Startansicht" })
      .click();
    await öffne(page, /^Apotheke am/);
    await starte(page, "pc1", "E-Rezept einlösen \\(eGK einlesen\\)");
    await bisZumEnde(page);
  });

  test("eHealth-KT bietet keine TI-Aktionen an (Issue #219)", async ({
    page,
  }) => {
    await menüAn(page, "kt1");
    await expect(eintrag(page, "VSDM-Prüfung anstoßen")).toHaveCount(0);
    await expect(eintrag(page, "Medikationsplan auslesen")).toHaveCount(0);
  });

  test("das Paket läuft sichtbar auf der hervorgehobenen Verbindung (L-12)", async ({
    page,
  }) => {
    await menüAn(page, "pc1");
    await eintrag(page, "Befund in die ePA hochladen").click();
    // Lage in jedem Bild messen: Abstand der Paketmitte zur nächsten hervorgehobenen Leitung
    const lagen = await page.evaluate(
      () =>
        new Promise<{ x: number; abstand: number }[]>((fertig) => {
          const lagen: { x: number; abstand: number }[] = [];
          const ende = performance.now() + 5000;
          const miss = () => {
            const paket = document.querySelector(".tiv-packet");
            const leitungen = [
              ...document.querySelectorAll<SVGPathElement>(
                ".is-sim path.tiv-edge",
              ),
            ];
            if (paket && leitungen.length > 0) {
              const r = paket.getBoundingClientRect();
              const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
              const abstände = leitungen.flatMap((l) => {
                const m = l.getScreenCTM();
                const länge = l.getTotalLength();
                return Array.from({ length: 101 }, (_, i) => {
                  const p = l
                    .getPointAtLength((länge * i) / 100)
                    .matrixTransform(m ?? undefined);
                  return Math.hypot(p.x - x, p.y - y);
                });
              });
              lagen.push({ x: Math.round(x), abstand: Math.min(...abstände) });
            }
            if (performance.now() < ende) requestAnimationFrame(miss);
            else fertig(lagen);
          };
          miss();
        }),
    );
    expect(new Set(lagen.map((l) => l.x)).size).toBeGreaterThan(20);
    expect(Math.max(...lagen.map((l) => l.abstand))).toBeLessThan(8);
  });

  test("Abspielen läuft von allein weiter (Tempo ändern, FR-9)", async ({
    page,
  }) => {
    await menüAn(page, "pc1");
    await eintrag(page, "Medikationsplan auslesen").click();
    const tempo = page.getByRole("slider", { name: "Tempo" });
    await tempo.fill("0.4");
    await expect(tempo).toHaveAttribute("aria-valuetext", "0.4×");
    await expect(spieler(page)).toContainText("Schritt 1 von");
    // ein Schritt zu 5 s, kein fester Wartepunkt
    await expect(spieler(page)).toContainText("Schritt 2 von", {
      timeout: 10_000,
    });
  });

  test("Abbrechen mit Esc, Leertaste pausiert, Schließen gibt den Fokus zurück (FR-10)", async ({
    page,
  }) => {
    await menüAn(page, "pc1");
    await eintrag(page, "E-Rezept ausstellen").click();
    await expect(spieler(page)).toBeFocused();
    await page.keyboard.press("Space");
    await expect(
      page.getByRole("button", { name: "Weiter abspielen" }),
    ).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(spieler(page)).toContainText("Schritt 2 von");
    await page.keyboard.press("Escape");
    await expect(spieler(page)).toContainText(abgebrochen);
    await page.getByRole("button", { name: "Schließen", exact: true }).click();
    await expect(spieler(page)).toBeHidden();
    await expect(gerät(page, "pc1")).toBeFocused();
  });

  test("Bearbeiten ist gesperrt: Ziehen und Palette, Störung bricht ab (Regelwerk 7)", async ({
    page,
  }) => {
    await starte(page, "pc1", "Medikationsplan auslesen");
    // Ohne Ziehen der Geräte schiebt die Geste nur die Ansicht: der Abstand
    // zum Switch bleibt gleich, wenn das PVS nicht wandert.
    const abstand = async () => {
      const [a, b] = await Promise.all([
        gerät(page, "pc1").boundingBox(),
        gerät(page, "sw1").boundingBox(),
      ]);
      if (!a || !b) throw new Error("Geräte nicht sichtbar");
      return { x: b.x - a.x, y: b.y - a.y };
    };
    // Die Ansicht gleitet erst zum Schritt (#495)
    await ruht(gerät(page, "pc1"));
    const vorher = await abstand();
    const von = await gerät(page, "pc1").boundingBox();
    if (!von) throw new Error("PVS nicht sichtbar");
    await page.mouse.move(von.x + 20, von.y + von.height / 2);
    await page.mouse.down();
    await page.mouse.move(von.x + 90, von.y + 60, { steps: 8 });
    await page.mouse.up();
    // WebKit rundet Teilpixel leicht anders: mit Toleranz vergleichen
    const nachher = await abstand();
    expect(nachher.x).toBeCloseTo(vorher.x, 1);
    expect(nachher.y).toBeCloseTo(vorher.y, 1);

    const kanten = await page.locator(".react-flow__edge").count();
    await öffnePalette(page);
    await page.getByRole("button", { name: /Switch hinzufügen$/ }).click();
    await expect(page.locator(".tiv-toasts")).toContainText(
      "Während der Simulation ist die Topologie gesperrt.",
    );
    await expect(gerät(page, "switch-1")).toHaveCount(0);
    await expect(page.locator(".react-flow__edge")).toHaveCount(kanten);

    // Störung am Konnektor bricht die Simulation ab
    await menüAn(page, "kon1");
    await eintrag(page, "Ausfall simulieren").click();
    await expect(spieler(page)).toContainText(abgebrochen);
    // Das Ziehen oben hat den Plan verschoben, der Knopf der Sicherheitsprüfung kann über dem Gerät liegen
    await page.getByRole("button", { name: "Übersicht" }).click();
    await menüAn(page, "kon1");
    await expect(eintrag(page, "Wieder in Betrieb nehmen")).toBeVisible();
  });

  test("Moduswechsel bricht die Simulation ab (Regelwerk 7)", async ({
    page,
  }) => {
    await starte(page, "pc1", "Medikationsplan auslesen");
    await page.getByRole("button", { name: "Erweitert" }).click();
    await expect(spieler(page)).toContainText(abgebrochen);
  });

  test("Detailpanel: nur die Überschrift ist live (FR-11, T-406)", async ({
    page,
  }) => {
    await gerät(page, "pc1").click();
    const panel = page.getByRole("complementary", { name: "Detailpanel" });
    const titel = panel.getByRole("heading", { level: 3 });
    await expect(titel).toContainText("Arbeitsplatz-PC");
    await expect(titel).toHaveAttribute("aria-live", "polite");
    await expect(panel.locator("#tiv-detail-body")).not.toHaveAttribute(
      "aria-live",
      /.*/,
    );
  });
});

test.describe("Simulation im Gebäude", { tag: "@actions-sim" }, () => {
  test("Klinikum: alle Geräte des Schritts sind frei zu sehen, eigener Zoom bleibt (#495)", async ({
    page,
  }) => {
    await page.goto("#/presets");
    await öffne(page, /^Klinikum St. Anna/);
    await schliesseBegleitkarte(page);
    await starte(page, "st_pc", "E-Rezept ausstellen");
    const titel = spieler(page).locator(".tiv-sim__title");
    const verdeckt = () =>
      page.evaluate(() => {
        const f = document
          .querySelector(".react-flow")
          ?.getBoundingClientRect();
        return [...document.querySelectorAll(".react-flow__node.is-sim")]
          .filter((n) => {
            const r = n.getBoundingClientRect();
            return (
              !f ||
              r.left < f.left ||
              r.right > f.right ||
              r.top < f.top ||
              r.bottom > f.bottom
            );
          })
          .map((n) => n.getAttribute("data-id"));
      });
    for (let i = 1; i <= 10; i++) {
      await expect(titel).toContainText(`Schritt ${String(i)} von 10`);
      await expect.poll(verdeckt).toEqual([]);
      if (i < 10)
        await page
          .getByRole("button", { name: "Schritt", exact: true })
          .click();
    }
    const zoom = page.locator(".tiv-zoom__level");
    await page.getByRole("button", { name: "Vergrößern" }).click();
    await page.getByRole("button", { name: "Vergrößern" }).click();
    await page.waitForTimeout(500);
    const eigener = await zoom.innerText();
    await page.getByRole("button", { name: "Zurück", exact: true }).click();
    await expect(titel).toContainText("Schritt 9 von 10");
    await page.waitForTimeout(600);
    await expect(zoom).toHaveText(eigener);
  });
});

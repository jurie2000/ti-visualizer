import { defineConfig, devices } from "@playwright/test";

const basePath = process.env["BASE_PATH"] ?? "/ti-visualizer/";
const port = Number(process.env["E2E_PORT"] ?? 4173);
const origin = `http://localhost:${String(port)}`;
// Öffentliche Adresse (mit Pfad und abschließendem „/“): kein lokaler Server.
const externeUrl = process.env["E2E_BASE_URL"];
// Firefox, WebKit und Tests mit @nightly laufen nur im Nightly-Lauf (E2E_ALLE_BROWSER=1), nicht in jedem PR (#309).
const alleBrowser = !!process.env["E2E_ALLE_BROWSER"];

export default defineConfig({
  testDir: "tests/e2e",
  // Einzelne Tests statt ganzer Dateien auf die CI-Teile verteilen (#297).
  fullyParallel: true,
  ...(alleBrowser ? {} : { grepInvert: /@nightly/ }),
  forbidOnly: !!process.env["CI"],
  retries: process.env["CI"] ? 1 : 0,
  reporter: process.env["CI"]
    ? [["list"], ["html", { open: "never" }]]
    : "list",
  use: {
    baseURL: externeUrl ?? `${origin}${basePath}`,
    // Der Service Worker meldet sich sonst in jedem Test; pwa.spec.ts schaltet ihn ein
    serviceWorkers: "block",
    // Die Einführung (M-24) läge sonst über der Fläche
    storageState: {
      cookies: [],
      origins: [
        {
          origin: new URL(externeUrl ?? origin).origin,
          localStorage: [{ name: "tiv.intro", value: "1" }],
        },
      ],
    },
    trace: "retain-on-failure",
    video: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // Suiten als Projekte; Auswahl auch per `--grep @smoke` bzw. `@a11y`.
  projects: [
    {
      name: "smoke",
      testMatch: "smoke.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "a11y",
      testMatch: "a11y.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "keyboard",
      testMatch: "keyboard.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "build-and-connect",
      testMatch: "build-and-connect.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "space",
      testMatch: "space.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "edit",
      testMatch: "edit.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // Tablet und kleine Bildschirme: Breiten setzt die Suite selbst
      name: "responsive",
      testMatch: "responsive.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "pwa",
      testMatch: "pwa.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "touch",
      testMatch: "touch.spec.ts",
      use: { ...devices["Desktop Chrome"], hasTouch: true, isMobile: true },
    },
    {
      // Ansicht für geteilte Projekte auf dem Handy, den Editor am Computer stellt die Suite selbst ein
      name: "ansicht",
      testMatch: "ansicht.spec.ts",
      use: { ...devices["Pixel 7"] },
    },
    {
      name: "touch-webkit",
      testMatch: "touch.spec.ts",
      use: { ...devices["iPad Pro 11 landscape"] },
    },
    {
      // Nur Chromium: Kartenart ist ein natives <select>, das in WebKit die CSP meldet.
      name: "tutorial",
      testMatch: "tutorial.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "guide",
      testMatch: "guide.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    // Suite `datei` als einzige in drei Browsern (Safari-Annäherung: WebKit).
    {
      name: "datei",
      testMatch: "datei.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "datei-firefox",
      testMatch: "datei.spec.ts",
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "datei-webkit",
      testMatch: "datei.spec.ts",
      use: { ...devices["Desktop Safari"] },
    },
    // Suite `actions-sim` wie `datei` in drei Browsern (WebKit: Inline-Styles verletzen dort die CSP).
    {
      name: "actions-sim",
      testMatch: "actions-sim.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "actions-sim-firefox",
      testMatch: "actions-sim.spec.ts",
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "actions-sim-webkit",
      testMatch: "actions-sim.spec.ts",
      use: { ...devices["Desktop Safari"] },
    },
    {
      // Injection-Suite und Fuzzing
      name: "security",
      testDir: "tests/security",
      testMatch: "*.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
  ].filter((p) => alleBrowser || !/-(firefox|webkit)$/.test(p.name)),
  // Mit E2E_BASE_URL (öffentliche Adresse) startet kein lokaler Server.
  ...(externeUrl
    ? {}
    : {
        webServer: {
          // In der CI liegt `dist/` schon aus der Stufe `build` vor (E2E_SKIP_BUILD).
          command: `${process.env["E2E_SKIP_BUILD"] ? "" : "pnpm build && "}pnpm exec vite preview --port ${String(port)} --strictPort`,
          url: `${origin}${basePath}`,
          reuseExistingServer: !process.env["CI"],
          timeout: 120_000,
          env: { BASE_PATH: basePath },
        },
      }),
});

import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { appVersion } from "./scripts/version.ts";

// Die Tauri-Brücke (Dateidialoge) läuft über ipc:, nur im Tauri-Build erlaubt.
const connect = process.env["TAURI_ENV_PLATFORM"]
  ? "connect-src 'self' ipc: http://ipc.localhost"
  : "connect-src 'self'";

// Wortlaut der Content-Security-Policy.
const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  connect,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join("; ");

// Nur im Build: `vite dev` setzt Styles inline (CSS-Import) und blockiert sie
// unter `style-src 'self'`. Der Build liefert CSS als Datei aus.
const haertung = (): Plugin => ({
  name: "ti-haertung",
  apply: "build",
  transformIndexHtml: () => [
    {
      tag: "meta",
      attrs: { "http-equiv": "Content-Security-Policy", content: csp },
      injectTo: "head-prepend",
    },
    {
      tag: "meta",
      attrs: { name: "referrer", content: "no-referrer" },
      injectTo: "head-prepend",
    },
  ],
});

export default defineConfig({
  // Die Tauri-App liefert die Dateien von der Wurzel aus (kein Unterpfad wie bei GitHub Pages).
  base:
    process.env["BASE_PATH"] ??
    (process.env["TAURI_ENV_PLATFORM"] ? "/" : "/ti-visualizer/"),
  define: { __APP_VERSION__: JSON.stringify(appVersion()) },
  plugins: [
    react(),
    haertung(),
    VitePWA({
      // Tauri liefert die Dateien selbst aus und aktualisiert sich über den Release
      disable: !!process.env["TAURI_ENV_PLATFORM"],
      registerType: "prompt",
      injectRegister: false,
      manifest: {
        name: "TI Visualizer",
        short_name: "TI Visualizer",
        description:
          "Telematikinfrastruktur verstehen: Geräte verbinden und Abläufe simulieren",
        lang: "de",
        display: "standalone",
        background_color: "#f5ead8",
        theme_color: "#f9f4ed",
        icons: [
          { src: "app-icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "app-icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "app-icon-maskable.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // Alles, auch die nachgeladene 3D-Ansicht: die App startet ohne Internet
        globPatterns: ["**/*.{js,css,html,png,jpg,svg,webp,woff2}"],
      },
    }),
  ],
  build: {
    // Der Ersatz lädt in alten Browsern nur früher, Module kommen auch ohne ihn.
    modulePreload: { polyfill: false },
    // Schriften nie als data:-URL einbetten, sonst blockiert `font-src 'self'` sie.
    assetsInlineLimit: (file) =>
      /\.(woff2?|ttf|otf)$/.test(file) ? false : undefined,
  },
});

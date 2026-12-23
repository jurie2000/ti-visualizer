import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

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
  plugins: [react(), haertung()],
  build: {
    // Schriften nie als data:-URL einbetten, sonst blockiert `font-src 'self'` sie.
    assetsInlineLimit: (file) =>
      /\.(woff2?|ttf|otf)$/.test(file) ? false : undefined,
  },
});

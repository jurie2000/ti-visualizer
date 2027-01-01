import "./styles";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { Viewer } from "./viewer/Viewer";
import { registerSW } from "virtual:pwa-register";
import { surface, usePwa, watchInstall, watchSurface } from "./store";
import { inTauri } from "./store/inTauri";
import { installTauriFilePickers } from "./store/tauriFiles";

if (inTauri()) installTauriFilePickers();

watchInstall();
watchSurface();
// Im Tauri-Build ist der Service Worker abgeschaltet (vite.config.ts)
const update = registerSW({
  onNeedRefresh: () => {
    usePwa.setState({ update: () => void update() });
  },
  onOfflineReady: () => {
    usePwa.setState({ offlineReady: true });
  },
});

const root = document.getElementById("root");
if (!root) throw new Error("Wurzelelement #root fehlt");

createRoot(root).render(
  <StrictMode>{surface() === "viewer" ? <Viewer /> : <App />}</StrictMode>,
);

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { registerSW } from "virtual:pwa-register";
import { usePwa, watchInstall } from "./store";
import { inTauri, installTauriFilePickers } from "./store/tauriFiles";
import "./styles/global.css";

if (inTauri()) installTauriFilePickers();

watchInstall();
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
  <StrictMode>
    <App />
  </StrictMode>,
);

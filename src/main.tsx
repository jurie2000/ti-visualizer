import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { inTauri, installTauriFilePickers } from "./store/tauriFiles";
import "./styles/global.css";

if (inTauri()) installTauriFilePickers();

const root = document.getElementById("root");
if (!root) throw new Error("Wurzelelement #root fehlt");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

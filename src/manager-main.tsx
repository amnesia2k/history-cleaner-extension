import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import Manager from "./ManagerApp.tsx";
import { applyTheme, readCachedTheme } from "./lib/theme.ts";

async function boot() {
  if (import.meta.env.DEV && !globalThis.chrome?.history) {
    await import("./lib/dev-mock.ts");
  }
  applyTheme(readCachedTheme());
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <Manager />
    </StrictMode>,
  );
}

boot();

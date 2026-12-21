import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { applyTheme, readCachedTheme } from "./lib/theme.ts";

async function boot() {
  // `bun run dev` serves the popup as a normal web page, where chrome.* APIs don't exist.
  if (import.meta.env.DEV && !globalThis.chrome?.history) {
    await import("./lib/dev-mock.ts");
  }
  applyTheme(readCachedTheme());
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

boot();

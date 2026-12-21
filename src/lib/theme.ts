import type { Theme } from "./types";

const CACHE_KEY = "hc-theme";

export function applyTheme(theme: Theme): void {
  const dark =
    theme === "dark" ||
    (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

/** The synced setting loads asynchronously; this cached copy avoids a white flash on open. */
export function readCachedTheme(): Theme {
  try {
    const value = localStorage.getItem(CACHE_KEY);
    if (value === "light" || value === "dark" || value === "system") return value;
  } catch {
    /* storage unavailable */
  }
  return "system";
}

export function cacheTheme(theme: Theme): void {
  try {
    localStorage.setItem(CACHE_KEY, theme);
  } catch {
    /* storage unavailable */
  }
}

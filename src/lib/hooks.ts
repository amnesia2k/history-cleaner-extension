import { useCallback, useEffect, useState } from "react";
import { getSettings, getStats, saveSettings } from "./storage";
import { applyTheme, cacheTheme } from "./theme";
import type { Settings, Stats, Theme } from "./types";

type AreaName = "sync" | "local" | "managed" | "session";

/** Subscribes to a storage area and re-reads it on every change. */
function useStorage<T>(area: AreaName, read: () => Promise<T>) {
  const [value, setValue] = useState<T | null>(null);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      read().then((v) => alive && setValue(v));
    };
    const onChanged = (_: unknown, changedArea: string) => {
      if (changedArea === area) refresh();
    };
    refresh();
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      alive = false;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, [area, read]);

  return [value, setValue] as const;
}

export function useSettings() {
  const [settings, setSettings] = useStorage("sync", getSettings);
  const update = useCallback(
    async (patch: Partial<Settings>) => {
      setSettings((prev) => (prev ? { ...prev, ...patch } : prev));
      await saveSettings(patch);
    },
    [setSettings],
  );
  return [settings, update] as const;
}

export function useStats(): Stats | null {
  return useStorage("local", getStats)[0];
}

export function useTheme(theme: Theme | undefined) {
  useEffect(() => {
    if (!theme) return;
    cacheTheme(theme);
    applyTheme(theme);
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme(theme);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);
}

/** Toast state plus a stable `notify` function; toasts hide after 3 seconds. */
export function useToast() {
  const [toast, setToast] = useState<{ id: number; message: string; tone: "success" | "warning" | "error" } | null>(null);
  const notify = useCallback((message: string, tone: "success" | "warning" | "error" = "success") => {
    setToast({ id: Date.now(), message, tone });
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);
  return [toast, notify] as const;
}

import type { Settings, Stats } from "./types";

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  savedSearches: [],
  autoCleanEnabled: true,
  rules: [],
};

export const DEFAULT_STATS: Stats = { deleted: 0, autoCleaned: 0 };

export async function getSettings(): Promise<Settings> {
  const data = await chrome.storage.sync.get(Object.keys(DEFAULT_SETTINGS));
  return { ...DEFAULT_SETTINGS, ...(data as Partial<Settings>) };
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  await chrome.storage.sync.set(patch);
}

export async function getStats(): Promise<Stats> {
  const data = await chrome.storage.local.get(Object.keys(DEFAULT_STATS));
  return { ...DEFAULT_STATS, ...(data as Partial<Stats>) };
}

export async function incrementStat(key: keyof Stats, by: number): Promise<void> {
  if (by <= 0) return;
  const stats = await getStats();
  await chrome.storage.local.set({ [key]: stats[key] + by });
}

/** Where a search term is looked for. */
export type MatchMode = "anywhere" | "url" | "title" | "domain";

/** Auto-clean rules only use modes that are known at visit time (titles often aren't). */
export type RuleMode = Extract<MatchMode, "domain" | "url">;

export type TimeRange = "hour" | "day" | "week" | "month" | "all";

export type Theme = "system" | "light" | "dark";

export interface SavedSearch {
  query: string;
  mode: MatchMode;
}

export interface AutoCleanRule {
  id: string;
  pattern: string;
  mode: RuleMode;
  enabled: boolean;
  createdAt: number;
}

/** Synced across the user's signed-in Chrome browsers. */
export interface Settings {
  theme: Theme;
  savedSearches: SavedSearch[];
  autoCleanEnabled: boolean;
  rules: AutoCleanRule[];
}

/** Local to this browser. */
export interface Stats {
  deleted: number;
  autoCleaned: number;
}

export type Message = { type: "auto-clean:run" };

export type MessageResponse =
  | { ok: true; deleted: number }
  | { ok: false; error: string };

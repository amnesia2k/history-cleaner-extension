import type { AutoCleanRule, MatchMode } from "./types";

/** Lower-cased fields of a history item, computed once so filtering stays fast. */
export interface Prepared {
  url: string;
  title: string;
  host: string;
}

export function hostnameOf(url?: string): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function prepare(item: { url?: string; title?: string }): Prepared {
  return {
    url: (item.url ?? "").toLowerCase(),
    title: (item.title ?? "").toLowerCase(),
    host: hostnameOf(item.url),
  };
}

/** "https://www.YouTube.com/watch?v=1" -> "youtube.com" */
export function normalizeDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/^www\./, "")
    .split(/[/?#:]/)[0]
    .replace(/\.$/, "");
}

/** Comma-separated input -> list of lower-cased terms. */
export function parseTerms(input: string): string[] {
  return input
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
}

export function matchesTerm(item: Prepared, term: string, mode: MatchMode): boolean {
  switch (mode) {
    case "domain": {
      const domain = normalizeDomain(term);
      return !!domain && (item.host === domain || item.host.endsWith("." + domain));
    }
    case "url":
      return item.url.includes(term);
    case "title":
      return item.title.includes(term);
    default:
      return item.url.includes(term) || item.title.includes(term);
  }
}

export function matchesAny(item: Prepared, terms: string[], mode: MatchMode): boolean {
  return terms.some((term) => matchesTerm(item, term, mode));
}

export function ruleMatches(item: Prepared, rule: AutoCleanRule): boolean {
  return rule.enabled && matchesTerm(item, rule.pattern.toLowerCase(), rule.mode);
}

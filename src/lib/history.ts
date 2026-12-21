import { hostnameOf, prepare, ruleMatches, type Prepared } from "./matching";
import type { AutoCleanRule, TimeRange } from "./types";

export interface Entry {
  id: string;
  url: string;
  title: string;
  host: string;
  lastVisitTime: number;
  visitCount: number;
  key: Prepared;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const RANGES: { value: TimeRange; label: string; ms: number | null }[] = [
  { value: "hour", label: "Last hour", ms: HOUR },
  { value: "day", label: "Last 24 hours", ms: DAY },
  { value: "week", label: "Last 7 days", ms: 7 * DAY },
  { value: "month", label: "Last 4 weeks", ms: 28 * DAY },
  { value: "all", label: "All time", ms: null },
];

/** Large enough to cover Chrome's ~90 days of retained history. */
const MAX_RESULTS = 1_000_000;

function startTimeFor(range: TimeRange): number {
  const ms = RANGES.find((r) => r.value === range)?.ms;
  return ms ? Date.now() - ms : 0;
}

export async function fetchHistory(range: TimeRange): Promise<Entry[]> {
  const items = await chrome.history.search({
    text: "",
    startTime: startTimeFor(range),
    maxResults: MAX_RESULTS,
  });
  const entries: Entry[] = [];
  for (const item of items) {
    if (!item.url) continue;
    const key = prepare(item);
    entries.push({
      id: item.id,
      url: item.url,
      title: item.title ?? "",
      host: key.host,
      lastVisitTime: item.lastVisitTime ?? 0,
      visitCount: item.visitCount ?? 0,
      key,
    });
  }
  return entries.sort((a, b) => b.lastVisitTime - a.lastVisitTime);
}

export interface DeleteResult {
  deleted: number;
  failed: number;
  deletedUrls: string[];
}

/** Deletes every visit to each URL, a few at a time, reporting progress. */
export async function deleteUrls(
  urls: string[],
  onProgress?: (done: number, total: number) => void,
): Promise<DeleteResult> {
  const deletedUrls: string[] = [];
  let failed = 0;
  let done = 0;
  let next = 0;

  const worker = async () => {
    while (next < urls.length) {
      const url = urls[next++];
      try {
        await chrome.history.deleteUrl({ url });
        deletedUrls.push(url);
      } catch {
        failed++;
      }
      done++;
      if (done === urls.length || done % 20 === 0) onProgress?.(done, urls.length);
    }
  };

  await Promise.all(Array.from({ length: Math.min(8, urls.length) }, worker));
  return { deleted: deletedUrls.length, failed, deletedUrls };
}

/** Removes every history entry that matches any of the given rules. */
export async function sweepWithRules(rules: AutoCleanRule[]): Promise<number> {
  const active = rules.filter((r) => r.enabled);
  if (!active.length) return 0;
  const items = await chrome.history.search({ text: "", startTime: 0, maxResults: MAX_RESULTS });
  const urls = items
    .filter((item) => {
      if (!item.url) return false;
      const key = prepare(item);
      return active.some((rule) => ruleMatches(key, rule));
    })
    .map((item) => item.url!);
  const { deleted } = await deleteUrls(urls);
  return deleted;
}

export interface SiteCount {
  host: string;
  visits: number;
}

export function topSites(entries: Entry[], limit = 8): SiteCount[] {
  const counts = new Map<string, number>();
  for (const e of entries) {
    if (!e.host) continue;
    counts.set(e.host, (counts.get(e.host) ?? 0) + Math.max(1, e.visitCount));
  }
  return [...counts]
    .map(([host, visits]) => ({ host, visits }))
    .sort((a, b) => b.visits - a.visits)
    .slice(0, limit);
}

/** Host of the tab the popup was opened on (via activeTab), if it's a web page. */
export async function getActiveTabHost(): Promise<string | null> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url || !/^https?:/.test(tab.url)) return null;
    return hostnameOf(tab.url) || null;
  } catch {
    return null;
  }
}

export function faviconUrl(pageUrl: string): string {
  const url = new URL(chrome.runtime.getURL("/_favicon/"));
  url.searchParams.set("pageUrl", pageUrl);
  url.searchParams.set("size", "32");
  return url.toString();
}

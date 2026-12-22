import { useEffect, useState } from "react";
import { Icon, type IconName } from "../components/Icon";
import { findDuplicates, loadBookmarks } from "../lib/bookmarks";
import { formatBytes } from "../lib/format";
import { duplicateTabs, loadTabs } from "../lib/tabs";
import type { Settings } from "../lib/types";

export type Section =
  | "overview"
  | "history"
  | "auto"
  | "recent"
  | "bookmarks"
  | "tabs"
  | "reading"
  | "downloads"
  | "clear"
  | "cookies"
  | "extensions"
  | "devices";

interface Stat {
  section: Section;
  icon: IconName;
  title: string;
  value: string;
  detail: string;
  /** Highlights something worth cleaning up. */
  attention?: boolean;
}

/** Runs a loader and turns failures (e.g. an API missing on older Chrome) into null. */
const safe = <T,>(p: Promise<T>) => p.catch(() => null);

async function gather(settings: Settings): Promise<Stat[]> {
  const fourWeeks = Date.now() - 28 * 24 * 60 * 60 * 1000;
  const [history, bookmarks, tabs, downloads, cookies, extensions, reading] = await Promise.all([
    safe(chrome.history.search({ text: "", startTime: fourWeeks, maxResults: 1_000_000 })),
    safe(loadBookmarks()),
    safe(loadTabs()),
    safe(chrome.downloads.search({ limit: 5000 })),
    safe(chrome.cookies.getAll({})),
    safe(chrome.management.getAll()),
    safe(chrome.readingList.query({})),
  ]);

  const stats: Stat[] = [];
  const n = (x: number) => x.toLocaleString();

  if (history) {
    stats.push({ section: "history", icon: "clock", title: "History", value: n(history.length), detail: "pages in the last 4 weeks" });
  }
  const rules = settings.rules.filter((r) => r.enabled).length;
  stats.push({
    section: "auto",
    icon: "zap",
    title: "Auto-clean",
    value: settings.autoCleanEnabled ? n(rules) : "Off",
    detail: settings.autoCleanEnabled ? (rules === 1 ? "active rule" : "active rules") : "paused",
  });
  if (tabs) {
    const all = tabs.windows.flatMap((w) => w.tabs);
    const dupes = duplicateTabs(all).length;
    stats.push({
      section: "tabs",
      icon: "tabs",
      title: "Open tabs",
      value: n(all.length),
      detail: dupes ? `${n(dupes)} duplicates` : `in ${n(tabs.windows.length)} windows`,
      attention: dupes > 0,
    });
  }
  if (bookmarks) {
    const extra = findDuplicates(bookmarks.bookmarks).reduce((s, g) => s + g.length - 1, 0);
    stats.push({
      section: "bookmarks",
      icon: "bookmark",
      title: "Bookmarks",
      value: n(bookmarks.bookmarks.length),
      detail: extra ? `${n(extra)} duplicates` : `in ${n(bookmarks.folders.length)} folders`,
      attention: extra > 0,
    });
  }
  if (downloads) {
    const onDisk = downloads
      .filter((d) => d.exists && d.state === "complete")
      .reduce((s, d) => s + Math.max(d.fileSize, d.totalBytes, 0), 0);
    stats.push({ section: "downloads", icon: "download", title: "Downloads", value: n(downloads.length), detail: `${formatBytes(onDisk)} on disk` });
  }
  if (reading) {
    const unread = reading.filter((e) => !e.hasBeenRead).length;
    stats.push({ section: "reading", icon: "book", title: "Reading list", value: n(unread), detail: `unread of ${n(reading.length)}` });
  }
  if (cookies) {
    const sites = new Set(cookies.map((c) => c.domain.replace(/^\./, "").replace(/^www\./, ""))).size;
    stats.push({ section: "cookies", icon: "cookie", title: "Cookies", value: n(cookies.length), detail: `from ${n(sites)} domains` });
  }
  if (extensions) {
    const others = extensions.filter((e) => e.id !== chrome.runtime.id);
    const on = others.filter((e) => e.enabled).length;
    stats.push({ section: "extensions", icon: "puzzle", title: "Extensions", value: n(on), detail: `on, of ${n(others.length)} installed` });
  }
  return stats;
}

export function OverviewView({ settings, onNavigate }: { settings: Settings; onNavigate: (s: Section) => void }) {
  const [stats, setStats] = useState<Stat[] | null>(null);

  useEffect(() => {
    let alive = true;
    gather(settings).then((s) => alive && setStats(s));
    return () => {
      alive = false;
    };
  }, [settings]);

  return (
    <div className="h-full overflow-y-auto p-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(stats ?? []).map((s) => (
          <button
            key={s.section}
            type="button"
            onClick={() => onNavigate(s.section)}
            className="focus-ring group rounded-lg border border-line bg-surface p-3.5 text-left transition-colors hover:border-line-strong"
          >
            <span className="flex items-center gap-2 text-xs text-muted">
              <Icon name={s.icon} className="size-3.5" />
              {s.title}
              <Icon name="arrowRight" className="ml-auto size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
            </span>
            <span className="mt-2 block text-2xl font-semibold tracking-tight tabular-nums">{s.value}</span>
            <span className={s.attention ? "text-xs text-danger" : "text-xs text-faint"}>{s.detail}</span>
          </button>
        ))}
        {!stats &&
          Array.from({ length: 8 }, (_, i) => <div key={i} className="h-[92px] animate-pulse rounded-lg bg-sunken" />)}
      </div>

      <h3 className="mt-6 mb-2 text-xs font-medium text-muted">Quick tasks</h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {(
          [
            ["clear", "eraser", "Clear cache or cookies", "Free up space or sign out of sites"],
            ["bookmarks", "copy", "Tidy bookmarks", "Remove duplicates and empty folders"],
            ["tabs", "moon", "Calm your tabs", "Close duplicates, sleep or group tabs"],
            ["downloads", "download", "Clean up downloads", "Find large or old files"],
            ["recent", "undo", "Reopen something you closed", "Recently closed tabs and windows"],
            ["devices", "monitor", "See your other devices", "Tabs open on your phone and computers"],
          ] as [Section, IconName, string, string][]
        ).map(([section, icon, title, body]) => (
          <button
            key={section}
            type="button"
            onClick={() => onNavigate(section)}
            className="focus-ring flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 text-left hover:border-line-strong"
          >
            <Icon name={icon} className="size-4 shrink-0 text-muted" />
            <span className="min-w-0">
              <span className="block text-[13px]">{title}</span>
              <span className="block text-[11.5px] text-faint">{body}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

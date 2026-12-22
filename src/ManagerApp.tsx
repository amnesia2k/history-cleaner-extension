import { useCallback, useEffect, useState } from "react";
import { Icon, Logo, type IconName } from "./components/Icon";
import { ThemeToggle } from "./components/ThemeToggle";
import { Toast } from "./components/ui";
import { cx } from "./lib/cx";
import { useSettings, useTheme, useToast } from "./lib/hooks";
import type { SavedSearch } from "./lib/types";
import { AutoCleanView } from "./views/AutoCleanView";
import { BookmarksView } from "./views/BookmarksView";
import { CleanView } from "./views/CleanView";
import { ClearDataView } from "./views/ClearDataView";
import { CookiesView } from "./views/CookiesView";
import { DevicesView } from "./views/DevicesView";
import { DownloadsView } from "./views/DownloadsView";
import { ExtensionsView } from "./views/ExtensionsView";
import { OverviewView, type Section } from "./views/OverviewView";
import { ReadingListView } from "./views/ReadingListView";
import { RecentView } from "./views/RecentView";
import { TabsView } from "./views/TabsView";

const NAV: { group?: string; items: { id: Section; label: string; icon: IconName; description: string }[] }[] = [
  { items: [{ id: "overview", label: "Overview", icon: "grid", description: "Everything at a glance." }] },
  {
    group: "History",
    items: [
      { id: "history", label: "History", icon: "clock", description: "Find and delete pages from your browsing history." },
      { id: "auto", label: "Auto-clean", icon: "zap", description: "Keep chosen sites out of your history automatically." },
      { id: "recent", label: "Recently closed", icon: "undo", description: "Reopen tabs and windows you closed." },
    ],
  },
  {
    group: "Organise",
    items: [
      { id: "bookmarks", label: "Bookmarks", icon: "bookmark", description: "Search, de-duplicate, sort, move and export bookmarks." },
      { id: "tabs", label: "Tabs", icon: "tabs", description: "Every open tab across your windows, plus saved sessions." },
      { id: "reading", label: "Reading list", icon: "book", description: "Pages you saved to read later." },
      { id: "downloads", label: "Downloads", icon: "download", description: "Your downloads and the files they left on disk." },
    ],
  },
  {
    group: "Privacy",
    items: [
      { id: "clear", label: "Clear data", icon: "eraser", description: "Clear cache, cookies, site data and more." },
      { id: "cookies", label: "Cookies", icon: "cookie", description: "Cookies by site. Keep the ones you need, clear the rest." },
    ],
  },
  {
    group: "Browser",
    items: [
      { id: "extensions", label: "Extensions", icon: "puzzle", description: "Turn extensions on or off, or remove them." },
      { id: "devices", label: "Devices", icon: "monitor", description: "Tabs open on your other signed-in devices." },
    ],
  },
];

const ALL = NAV.flatMap((g) => g.items);
const isSection = (s: string): s is Section => ALL.some((i) => i.id === s);
const fromHash = (): Section => {
  const h = location.hash.slice(1);
  return isSection(h) ? h : "overview";
};

export default function ManagerApp() {
  const [settings, update] = useSettings();
  const [toast, notify] = useToast();
  const [section, setSection] = useState<Section>(fromHash);
  const [search, setSearch] = useState<{ key: number; value?: SavedSearch }>({ key: 0 });
  useTheme(settings?.theme);

  useEffect(() => {
    const onHash = () => setSection(fromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const go = useCallback((s: Section) => {
    location.hash = s;
    setSection(s);
  }, []);

  const findInHistory = useCallback(
    (host: string) => {
      setSearch((prev) => ({ key: prev.key + 1, value: { query: host, mode: "domain" } }));
      go("history");
    },
    [go],
  );

  const current = ALL.find((i) => i.id === section)!;

  return (
    <div className="flex h-full">
      <aside className="flex w-56 shrink-0 flex-col border-r border-line bg-surface">
        <div className="flex items-center gap-2 px-4 pt-4 pb-3">
          <Logo className="size-6" />
          <span className="text-sm font-semibold">History Cleaner</span>
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-4" aria-label="Sections">
          {NAV.map((g, gi) => (
            <div key={gi} className="mt-3 first:mt-0">
              {g.group && <p className="px-2 pb-1 text-[11px] font-medium text-faint">{g.group}</p>}
              {g.items.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  aria-current={section === item.id ? "page" : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    go(item.id);
                  }}
                  className={cx(
                    "focus-ring flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] transition-colors",
                    section === item.id ? "bg-sunken font-medium text-ink" : "text-muted hover:bg-sunken hover:text-ink",
                  )}
                >
                  <Icon name={item.icon} className="size-4" />
                  {item.label}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-line p-2">
          <ThemeToggle
            theme={settings?.theme}
            onChange={(theme) => update({ theme })}
            showLabel
            className="focus-ring flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] text-muted hover:bg-sunken hover:text-ink"
          />
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <div className="mx-auto flex h-full min-h-0 w-full max-w-4xl flex-col px-8 pt-6 pb-6">
          <header className="mb-4">
            <h1 className="text-lg font-semibold tracking-tight">{current.label}</h1>
            <p className="mt-0.5 text-[13px] text-muted">{current.description}</p>
          </header>
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-line bg-canvas">
            {settings && (
              <>
                {section === "overview" && <OverviewView settings={settings} onNavigate={go} />}
                {section === "history" && (
                  <CleanView key={search.key} initialSearch={search.value} settings={settings} update={update} notify={notify} />
                )}
                {section === "auto" && <AutoCleanView settings={settings} update={update} notify={notify} />}
                {section === "recent" && <RecentView notify={notify} />}
                {section === "bookmarks" && <BookmarksView notify={notify} />}
                {section === "tabs" && <TabsView notify={notify} />}
                {section === "reading" && <ReadingListView notify={notify} />}
                {section === "downloads" && <DownloadsView notify={notify} />}
                {section === "clear" && <ClearDataView notify={notify} />}
                {section === "cookies" && <CookiesView notify={notify} />}
                {section === "extensions" && <ExtensionsView notify={notify} />}
                {section === "devices" && (
                  <DevicesView settings={settings} update={update} notify={notify} onFindInHistory={findInHistory} />
                )}
              </>
            )}
          </div>
        </div>
      </main>

      <Toast toast={toast} />
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState, type MouseEvent } from "react";
import { Icon } from "../components/Icon";
import { ActionBar, EmptyState, Favicon, Highlight, Pills, SearchField, SelectAllBar, type Tone } from "../components/ui";
import { cx } from "../lib/cx";
import { displayUrl, fullDate, plural, timeAgo } from "../lib/format";
import { parseTerms } from "../lib/matching";
import { useSelection } from "../lib/selection";

type Entry = chrome.readingList.ReadingListEntry;
type Filter = "unread" | "read" | "all";

function onReadingListChanged(listener: () => void): () => void {
  const events = [chrome.readingList.onEntryAdded, chrome.readingList.onEntryRemoved, chrome.readingList.onEntryUpdated] as {
    addListener(fn: () => void): void;
    removeListener(fn: () => void): void;
  }[];
  events.forEach((e) => e.addListener(listener));
  return () => events.forEach((e) => e.removeListener(listener));
}

async function load(): Promise<Entry[]> {
  const entries = await chrome.readingList.query({});
  return entries.sort((a, b) => b.creationTime - a.creationTime);
}

export function ReadingListView({ notify }: { notify: (message: string, tone?: Tone) => void }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [now, setNow] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("unread");
  const { selected, toggle, toggleAll, clear } = useSelection<string>();

  const apply = useCallback((list: Entry[]) => {
    setEntries(list);
    setNow(Date.now());
  }, []);
  const reload = useCallback(() => load().then(apply), [apply]);

  useEffect(() => {
    let alive = true;
    const refresh = () => load().then((list) => alive && apply(list));
    refresh();
    const off = onReadingListChanged(refresh);
    return () => {
      alive = false;
      off();
    };
  }, [apply]);

  const terms = useMemo(() => parseTerms(query), [query]);
  const list = useMemo(
    () =>
      (entries ?? []).filter((e) => {
        if (filter === "unread" && e.hasBeenRead) return false;
        if (filter === "read" && !e.hasBeenRead) return false;
        return !terms.length || terms.some((t) => `${e.title} ${e.url}`.toLowerCase().includes(t));
      }),
    [entries, filter, terms],
  );
  const chosen = useMemo(() => list.filter((e) => selected.has(e.url)), [list, selected]);

  const addCurrent = async () => {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    // The manager page itself is usually the active tab, so fall back to the most recent web tab.
    const candidates = /^https?:/.test(tab?.url ?? "")
      ? [tab]
      : (await chrome.tabs.query({ lastFocusedWindow: true })).filter((t) => /^https?:/.test(t.url ?? ""));
    const target = candidates.sort((a, b) => ((b as { lastAccessed?: number }).lastAccessed ?? 0) - ((a as { lastAccessed?: number }).lastAccessed ?? 0))[0];
    if (!target?.url) {
      notify("No web page to add", "warning");
      return;
    }
    try {
      await chrome.readingList.addEntry({ url: target.url, title: target.title || target.url, hasBeenRead: false });
      notify(`Added “${target.title || target.url}”`);
    } catch (err) {
      notify(err instanceof Error && /exists/i.test(err.message) ? "Already in your reading list" : String(err), "warning");
    }
  };

  const markRead = async (items: Entry[], read: boolean) => {
    for (const e of items) await chrome.readingList.updateEntry({ url: e.url, hasBeenRead: read });
    clear();
    reload();
  };

  const remove = async (items: Entry[]) => {
    for (const e of items) await chrome.readingList.removeEntry({ url: e.url });
    clear();
    reload();
    notify(`Removed ${plural(items.length, "item")}`);
  };

  if (!entries) return null;

  const unread = entries.filter((e) => !e.hasBeenRead).length;
  const read = entries.length - unread;

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 px-4 pt-3 pb-3">
        <SearchField value={query} onChange={setQuery} placeholder="Search reading list" />
        <div className="flex flex-wrap items-center gap-2">
          <Pills
            value={filter}
            onChange={(f) => {
              setFilter(f);
              clear();
            }}
            options={[
              { value: "unread", label: "Unread", count: unread },
              { value: "read", label: "Read", count: read },
              { value: "all", label: "All", count: entries.length },
            ]}
          />
          <span className="ml-auto flex gap-2">
            {read > 0 && (
              <button type="button" onClick={() => remove(entries.filter((e) => e.hasBeenRead))} className="btn btn-secondary h-7 text-xs">
                Clear {read} read
              </button>
            )}
            <button type="button" onClick={addCurrent} className="btn btn-primary h-7 text-xs">
              <Icon name="plus" className="size-3.5" />
              Add current page
            </button>
          </span>
        </div>
      </div>

      {list.length > 0 && (
        <SelectAllBar
          total={list.length}
          selected={chosen.length}
          onToggleAll={() => toggleAll(list.map((e) => e.url))}
          label={plural(list.length, "item")}
        />
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {list.length === 0 ? (
          <EmptyState
            title={filter === "unread" ? "All caught up" : "Nothing here"}
            body={filter === "unread" ? "Nothing unread in your reading list." : undefined}
          />
        ) : (
          <ul>
            {list.map((e) => {
              const stop = (fn: () => unknown) => (ev: MouseEvent) => {
                ev.preventDefault();
                fn();
              };
              return (
                <li key={e.url}>
                  <label className="group flex cursor-pointer items-center gap-3 px-4 py-2 hover:bg-sunken">
                    <input type="checkbox" className="checkbox" checked={selected.has(e.url)} onChange={() => toggle(e.url)} />
                    <Favicon url={e.url} />
                    <div className={cx("min-w-0 flex-1", e.hasBeenRead && "text-muted")}>
                      <p className="truncate text-[13px] leading-snug" title={e.title}>
                        <Highlight text={e.title || displayUrl(e.url)} terms={terms} />
                      </p>
                      <p className="truncate text-[11.5px] leading-snug text-faint">
                        <Highlight text={displayUrl(e.url)} terms={terms} />
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-faint tabular-nums group-hover:hidden" title={fullDate(e.creationTime)}>
                      {timeAgo(e.creationTime, now)}
                    </span>
                    <span className="hidden shrink-0 group-hover:flex">
                      <button
                        type="button"
                        className="icon-btn"
                        title="Open and mark read"
                        aria-label="Open and mark read"
                        onClick={stop(async () => {
                          await chrome.tabs.create({ url: e.url });
                          await chrome.readingList.updateEntry({ url: e.url, hasBeenRead: true });
                        })}
                      >
                        <Icon name="external" className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        title={e.hasBeenRead ? "Mark unread" : "Mark read"}
                        aria-label={e.hasBeenRead ? "Mark unread" : "Mark read"}
                        onClick={stop(() => markRead([e], !e.hasBeenRead))}
                      >
                        <Icon name="check" className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn hover:text-danger"
                        title="Remove"
                        aria-label="Remove"
                        onClick={stop(() => remove([e]))}
                      >
                        <Icon name="x" className="size-3.5" />
                      </button>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {chosen.length > 0 && (
        <ActionBar selected={chosen.length} total={list.length}>
          <button type="button" onClick={() => markRead(chosen, true)} className="btn btn-secondary">
            Mark read
          </button>
          <button type="button" onClick={() => markRead(chosen, false)} className="btn btn-secondary">
            Mark unread
          </button>
          <button type="button" onClick={() => remove(chosen)} className="btn btn-danger">
            Remove
          </button>
        </ActionBar>
      )}
    </div>
  );
}

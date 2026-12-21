import { useCallback, useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
import { Icon } from "../components/Icon";
import { Chip, ConfirmDialog, Favicon, Highlight, Select, type Tone } from "../components/ui";
import { cx } from "../lib/cx";
import { displayUrl, fullDate, plural, timeAgo } from "../lib/format";
import { RANGES, deleteUrls, fetchHistory, getActiveTabHost, topSites, type Entry } from "../lib/history";
import { matchesAny, parseTerms } from "../lib/matching";
import { incrementStat } from "../lib/storage";
import type { MatchMode, SavedSearch, Settings, TimeRange } from "../lib/types";

const MODES: { value: MatchMode; label: string }[] = [
  { value: "anywhere", label: "Title or URL" },
  { value: "domain", label: "Website" },
  { value: "url", label: "URL only" },
  { value: "title", label: "Title only" },
];

const PAGE_SIZE = 150;
const MAX_SAVED = 12;
const EMPTY = new Set<string>();

interface Props {
  settings: Settings;
  update: (patch: Partial<Settings>) => Promise<void>;
  notify: (message: string, tone?: Tone) => void;
  /** Pre-fills the search, e.g. when jumping here from the Devices tab. */
  initialSearch?: SavedSearch;
}

export function CleanView({ settings, update, notify, initialSearch }: Props) {
  const [query, setQuery] = useState(initialSearch?.query ?? "");
  const [mode, setMode] = useState<MatchMode>(initialSearch?.mode ?? "anywhere");
  const [range, setRange] = useState<TimeRange>("all");
  const [data, setData] = useState<{ range: TimeRange; entries: Entry[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentHost, setCurrentHost] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  // Per-filter UI state; resets automatically when the filter changes.
  const [excluded, setExcluded] = useState({ key: "", ids: EMPTY });
  const [page, setPage] = useState({ key: "", count: PAGE_SIZE });
  const [confirming, setConfirming] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  useEffect(() => {
    let alive = true;
    fetchHistory(range)
      .then((entries) => {
        if (!alive) return;
        setData({ range, entries });
        setError(null);
      })
      .catch((err) => alive && setError(String(err?.message ?? err)));
    return () => {
      alive = false;
    };
  }, [range]);

  useEffect(() => {
    getActiveTabHost().then(setCurrentHost);
  }, []);

  const deferredQuery = useDeferredValue(query);
  const terms = useMemo(() => parseTerms(deferredQuery), [deferredQuery]);
  const loading = data?.range !== range;
  const entries = useMemo(() => data?.entries ?? [], [data]);

  const matches = useMemo(
    () => (terms.length ? entries.filter((e) => matchesAny(e.key, terms, mode)) : []),
    [entries, terms, mode],
  );

  const filterKey = `${range}|${mode}|${terms.join(",")}`;
  const excludedIds = excluded.key === filterKey ? excluded.ids : EMPTY;
  const visibleCount = page.key === filterKey ? page.count : PAGE_SIZE;
  const selected = useMemo(() => matches.filter((m) => !excludedIds.has(m.id)), [matches, excludedIds]);
  const allSelected = matches.length > 0 && selected.length === matches.length;
  const someSelected = selected.length > 0 && !allSelected;

  const toggle = (id: string) => {
    const ids = new Set(excludedIds);
    if (ids.has(id)) ids.delete(id);
    else ids.add(id);
    setExcluded({ key: filterKey, ids });
  };

  const toggleAll = () =>
    setExcluded({ key: filterKey, ids: allSelected ? new Set(matches.map((m) => m.id)) : EMPTY });

  const searchFor = (q: string, m: MatchMode) => {
    setQuery(q);
    setMode(m);
  };

  const trimmed = query.trim();
  const isSaved = settings.savedSearches.some((s) => s.query === trimmed && s.mode === mode);
  const toggleSaved = () => {
    if (!trimmed) return;
    const rest = settings.savedSearches.filter((s) => !(s.query === trimmed && s.mode === mode));
    if (isSaved) {
      update({ savedSearches: rest });
    } else {
      update({ savedSearches: [{ query: trimmed, mode }, ...rest].slice(0, MAX_SAVED) });
      notify("Search saved");
    }
  };
  const removeSaved = (s: SavedSearch) =>
    update({ savedSearches: settings.savedSearches.filter((x) => x !== s) });

  const cancelConfirm = useCallback(() => setConfirming(false), []);

  const handleDelete = async () => {
    const urls = selected.map((s) => s.url);
    setProgress({ done: 0, total: urls.length });
    const result = await deleteUrls(urls, (done, total) => setProgress({ done, total }));
    const removed = new Set(result.deletedUrls);
    setData((d) => d && { ...d, entries: d.entries.filter((e) => !removed.has(e.url)) });
    setProgress(null);
    setConfirming(false);
    await incrementStat("deleted", result.deleted);
    if (result.failed) {
      notify(`Deleted ${plural(result.deleted, "page")} · ${result.failed} failed`, "warning");
    } else {
      notify(`Deleted ${plural(result.deleted, "page")} from history`);
    }
  };

  const sites = useMemo(() => topSites(entries), [entries]);
  const rangeLabel = RANGES.find((r) => r.value === range)!.label;

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 px-4 pt-3 pb-3">
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && query && (e.preventDefault(), setQuery(""))}
            placeholder={mode === "domain" ? "Website, e.g. youtube.com" : "Search your history"}
            aria-label="Search history"
            spellCheck={false}
            className="field w-full pr-16 pl-9"
          />
          <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center">
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="icon-btn">
                <Icon name="x" className="size-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleSaved}
              disabled={!trimmed}
              aria-pressed={isSaved}
              aria-label={isSaved ? "Remove saved search" : "Save this search"}
              title={isSaved ? "Remove saved search" : "Save this search"}
              className={cx("icon-btn", isSaved && "text-ink")}
            >
              <Icon name="star" className="size-3.5" fill={isSaved ? "currentColor" : "none"} />
            </button>
          </div>
        </div>
        <div className="flex gap-2">
          <Select label="Match in" value={mode} options={MODES} onChange={setMode} />
          <Select label="Time range" value={range} options={RANGES} onChange={setRange} />
        </div>
      </div>

      {terms.length > 0 && matches.length > 0 && (
        <div className="flex items-center gap-3 border-y border-line px-4 py-1.5 text-xs">
          <label className="flex cursor-pointer items-center gap-2 text-muted hover:text-ink">
            <input
              type="checkbox"
              className="checkbox"
              checked={allSelected}
              ref={(el) => {
                if (el) el.indeterminate = someSelected;
              }}
              onChange={toggleAll}
            />
            Select all
          </label>
          <span className="ml-auto text-faint tabular-nums">{plural(matches.length, "match", "matches")}</span>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {error ? (
          <EmptyState title="Couldn't read your history" body={error} />
        ) : loading && !data ? (
          <Skeleton />
        ) : terms.length === 0 ? (
          <IdleState
            currentHost={currentHost}
            saved={settings.savedSearches}
            sites={sites}
            rangeLabel={rangeLabel}
            onSearch={searchFor}
            onRemoveSaved={removeSaved}
          />
        ) : matches.length === 0 ? (
          <EmptyState
            title="No matching pages"
            body={
              range === "all"
                ? `Nothing in your history matches “${deferredQuery.trim()}”.`
                : `Nothing from the ${rangeLabel.toLowerCase()} matches. Try “All time”.`
            }
          />
        ) : (
          <ul className={cx(loading && "opacity-60")}>
            {matches.slice(0, visibleCount).map((entry) => (
              <Row
                key={entry.id}
                entry={entry}
                terms={mode === "domain" ? [] : terms}
                checked={!excludedIds.has(entry.id)}
                onToggle={() => toggle(entry.id)}
                now={now}
              />
            ))}
            {matches.length > visibleCount && (
              <li className="p-3 text-center">
                <button
                  type="button"
                  onClick={() => setPage({ key: filterKey, count: visibleCount + PAGE_SIZE })}
                  className="btn btn-secondary h-8 text-xs"
                >
                  Show more ({(matches.length - visibleCount).toLocaleString()} left)
                </button>
              </li>
            )}
          </ul>
        )}
      </div>

      {terms.length > 0 && matches.length > 0 && (
        <div className="flex items-center gap-3 border-t border-line bg-surface px-4 py-2.5">
          <p className="min-w-0 flex-1 text-xs text-muted">
            <span className="font-medium text-ink tabular-nums">{selected.length.toLocaleString()}</span> of{" "}
            {matches.length.toLocaleString()} selected
          </p>
          <button
            type="button"
            disabled={selected.length === 0}
            onClick={() => setConfirming(true)}
            className="btn btn-danger"
          >
            <Icon name="trash" className="size-3.5" />
            Delete
          </button>
        </div>
      )}

      {confirming && (
        <ConfirmDialog
          title={`Delete ${plural(selected.length, "page")} from history?`}
          description={
            <>
              Every visit to {selected.length === 1 ? "this page" : "these pages"} will be removed, including visits
              outside the selected time range. This can't be undone.
            </>
          }
          confirmLabel="Delete"
          progress={progress}
          onConfirm={handleDelete}
          onCancel={cancelConfirm}
        />
      )}
    </div>
  );
}

function Row({
  entry,
  terms,
  checked,
  onToggle,
  now,
}: {
  entry: Entry;
  terms: string[];
  checked: boolean;
  onToggle: () => void;
  now: number;
}) {
  const url = displayUrl(entry.url);
  return (
    <li>
      <label className="group flex cursor-pointer items-center gap-3 px-4 py-2 transition-colors hover:bg-sunken">
        <input type="checkbox" className="checkbox" checked={checked} onChange={onToggle} />
        <Favicon url={entry.url} />
        <div className={cx("min-w-0 flex-1", !checked && "opacity-50")}>
          <p className="truncate text-[13px] leading-snug" title={entry.title || entry.url}>
            <Highlight text={entry.title || url} terms={terms} />
          </p>
          <p className="truncate text-[11.5px] leading-snug text-faint" title={entry.url}>
            <Highlight text={url} terms={terms} />
          </p>
        </div>
        <span
          className="shrink-0 text-[11px] text-faint tabular-nums group-hover:hidden"
          title={`${fullDate(entry.lastVisitTime)} · ${plural(entry.visitCount, "visit")}`}
        >
          {timeAgo(entry.lastVisitTime, now)}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            chrome.tabs.create({ url: entry.url });
          }}
          aria-label="Open in new tab"
          title="Open in new tab"
          className="icon-btn -my-1 hidden group-hover:inline-grid"
        >
          <Icon name="external" className="size-3.5" />
        </button>
      </label>
    </li>
  );
}

function IdleState({
  currentHost,
  saved,
  sites,
  rangeLabel,
  onSearch,
  onRemoveSaved,
}: {
  currentHost: string | null;
  saved: SavedSearch[];
  sites: { host: string; visits: number }[];
  rangeLabel: string;
  onSearch: (query: string, mode: MatchMode) => void;
  onRemoveSaved: (s: SavedSearch) => void;
}) {
  return (
    <div className="space-y-5 px-4 pt-1 pb-4">
      {currentHost && (
        <button
          type="button"
          onClick={() => onSearch(currentHost, "domain")}
          className="focus-ring group flex w-full items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 text-left transition-colors hover:border-line-strong"
        >
          <Favicon url={`https://${currentHost}`} />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-faint">This site</p>
            <p className="truncate text-[13px] font-medium">{currentHost}</p>
          </div>
          <span className="text-xs text-muted group-hover:text-ink">Find visits</span>
          <Icon name="chevron" className="size-3.5 -rotate-90 text-faint" />
        </button>
      )}

      {saved.length > 0 && (
        <Section title="Saved searches">
          {saved.map((s) => (
            <Chip
              key={`${s.mode}:${s.query}`}
              onClick={() => onSearch(s.query, s.mode)}
              onRemove={() => onRemoveSaved(s)}
              title={`Search ${MODES.find((m) => m.value === s.mode)?.label.toLowerCase()}`}
            >
              {s.query}
            </Chip>
          ))}
        </Section>
      )}

      {sites.length > 0 ? (
        <Section title={`Most visited, ${rangeLabel.toLowerCase()}`}>
          {sites.map((site) => (
            <Chip
              key={site.host}
              onClick={() => onSearch(site.host, "domain")}
              icon={<Favicon url={`https://${site.host}`} className="size-3.5" />}
              title={`${site.visits.toLocaleString()} visits`}
            >
              {site.host}
            </Chip>
          ))}
        </Section>
      ) : (
        <EmptyState title="Nothing here" body={`Your history for the ${rangeLabel.toLowerCase()} is empty.`} />
      )}

      <p className="text-[11px] leading-relaxed text-faint">
        Separate keywords with commas to search for several at once, like <span className="text-muted">reddit, twitter</span>.
      </p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-xs font-medium text-muted">{title}</h3>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </section>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="px-8 py-12 text-center">
      <p className="text-[13px] font-medium">{title}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">{body}</p>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-3 px-4 py-2" aria-label="Loading history">
      {[70, 45, 60, 52].map((w, i) => (
        <div key={i} className="h-6 animate-pulse rounded-md bg-sunken" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}

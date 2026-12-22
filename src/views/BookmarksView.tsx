import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "../components/Icon";
import {
  ActionBar,
  ConfirmDialog,
  EmptyState,
  Favicon,
  Highlight,
  Pills,
  SearchField,
  SelectAllBar,
  type Tone,
} from "../components/ui";
import {
  emptyFolders,
  findDuplicates,
  folderLabel,
  loadBookmarks,
  onBookmarksChanged,
  saveTextFile,
  sortFolder,
  toBookmarkHtml,
  type BookmarkData,
  type BookmarkItem,
  type SortOrder,
} from "../lib/bookmarks";
import { cx } from "../lib/cx";
import { displayUrl, fullDate, plural } from "../lib/format";
import { parseTerms } from "../lib/matching";
import { useSelection } from "../lib/selection";

type Filter = "all" | "duplicates" | "empty";

const SORTS: { value: SortOrder; label: string }[] = [
  { value: "title", label: "Name A–Z" },
  { value: "url", label: "Address A–Z" },
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
];

const PAGE = 200;

export function BookmarksView({ notify }: { notify: (message: string, tone?: Tone) => void }) {
  const [data, setData] = useState<BookmarkData | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(PAGE);
  const [moveTo, setMoveTo] = useState("");
  const [sortTarget, setSortTarget] = useState("1");
  const [sortOrder, setSortOrder] = useState<SortOrder>("title");
  const [confirming, setConfirming] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const { selected, toggle, toggleAll, set, clear } = useSelection<string>();

  const reload = useCallback(() => loadBookmarks().then(setData), []);

  useEffect(() => {
    let alive = true;
    loadBookmarks().then((d) => alive && setData(d));
    const off = onBookmarksChanged(() => loadBookmarks().then((d) => alive && setData(d)));
    return () => {
      alive = false;
      off();
    };
  }, []);

  const terms = useMemo(() => parseTerms(query), [query]);
  const matchesQuery = useCallback(
    (b: BookmarkItem) =>
      terms.length === 0 ||
      terms.some((t) => [b.title, b.url ?? "", b.path].some((field) => field.toLowerCase().includes(t))),
    [terms],
  );

  const duplicateGroups = useMemo(() => (data ? findDuplicates(data.bookmarks) : []), [data]);
  const empties = useMemo(() => (data ? emptyFolders(data.folders) : []), [data]);

  const list: BookmarkItem[] = useMemo(() => {
    if (!data) return [];
    if (filter === "duplicates") return duplicateGroups.flat().filter(matchesQuery);
    if (filter === "empty") return empties.filter(matchesQuery);
    return data.bookmarks.filter(matchesQuery).sort((a, b) => b.dateAdded - a.dateAdded);
  }, [data, filter, duplicateGroups, empties, matchesQuery]);

  const ids = useMemo(() => list.map((b) => b.id), [list]);
  const chosen = useMemo(() => list.filter((b) => selected.has(b.id)), [list, selected]);
  const movableFolders = useMemo(
    () => (data?.folders ?? []).slice().sort((a, b) => folderLabel(a).localeCompare(folderLabel(b))),
    [data],
  );

  const changeFilter = (f: Filter) => {
    setFilter(f);
    setLimit(PAGE);
    clear();
  };

  const selectExtraCopies = () => set(duplicateGroups.flatMap((g) => g.slice(1).map((b) => b.id)));

  const deleteSelected = async () => {
    const items = chosen;
    setProgress({ done: 0, total: items.length });
    let failed = 0;
    for (const [i, item] of items.entries()) {
      try {
        if (item.isFolder) await chrome.bookmarks.removeTree(item.id);
        else await chrome.bookmarks.remove(item.id);
      } catch {
        failed++;
      }
      if (i % 10 === 0) setProgress({ done: i + 1, total: items.length });
    }
    setProgress(null);
    setConfirming(false);
    clear();
    await reload();
    notify(
      failed ? `Deleted ${items.length - failed}, ${failed} failed` : `Deleted ${plural(items.length, "item")}`,
      failed ? "warning" : "success",
    );
  };

  const moveSelected = async () => {
    if (!moveTo) return;
    let moved = 0;
    for (const item of chosen) {
      if (item.id === moveTo) continue;
      try {
        await chrome.bookmarks.move(item.id, { parentId: moveTo });
        moved++;
      } catch {
        /* moving a folder into itself fails; skip it */
      }
    }
    clear();
    await reload();
    notify(`Moved ${plural(moved, "item")}`);
  };

  const openSelected = async () => {
    const urls = chosen.flatMap((b) => (b.url ? [b.url] : []));
    if (urls.length > 25 && !confirm(`Open ${urls.length} tabs?`)) return;
    for (const url of urls) await chrome.tabs.create({ url, active: false });
  };

  const runSort = async () => {
    const count = await sortFolder(sortTarget, sortOrder);
    notify(`Sorted ${plural(count, "item")}`);
  };

  const exportAll = () => {
    if (!data) return;
    saveTextFile(`bookmarks-${new Date().toISOString().slice(0, 10)}.html`, toBookmarkHtml(data.tree));
    notify("Bookmarks exported");
  };

  if (!data) return null;

  const dupExtra = duplicateGroups.reduce((n, g) => n + g.length - 1, 0);

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 px-4 pt-3 pb-3">
        <SearchField value={query} onChange={setQuery} placeholder="Search bookmarks by name, address or folder" />
        <div className="flex flex-wrap items-center gap-2">
          <Pills
            value={filter}
            onChange={changeFilter}
            options={[
              { value: "all", label: "All", count: data.bookmarks.length },
              { value: "duplicates", label: "Duplicates", count: dupExtra },
              { value: "empty", label: "Empty folders", count: empties.length },
            ]}
          />
          <button type="button" onClick={exportAll} className="btn btn-secondary ml-auto h-7 text-xs">
            <Icon name="download" className="size-3.5" />
            Export
          </button>
        </div>
        {filter === "all" && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <Icon name="sort" className="size-3.5" />
            Sort
            <select value={sortTarget} onChange={(e) => setSortTarget(e.target.value)} className="field h-7 max-w-56 px-2 text-xs">
              {movableFolders.map((f) => (
                <option key={f.id} value={f.id}>
                  {folderLabel(f)}
                </option>
              ))}
            </select>
            by
            <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as SortOrder)} className="field h-7 px-2 text-xs">
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <button type="button" onClick={runSort} className="btn btn-secondary h-7 text-xs">
              Sort folder
            </button>
          </div>
        )}
        {filter === "duplicates" && dupExtra > 0 && (
          <p className="text-xs text-muted">
            {plural(duplicateGroups.length, "page")} saved more than once.{" "}
            <button type="button" onClick={selectExtraCopies} className="font-medium text-ink underline underline-offset-2">
              Select the extra copies
            </button>{" "}
            (keeps the oldest of each).
          </p>
        )}
      </div>

      {list.length > 0 && (
        <SelectAllBar
          total={list.length}
          selected={chosen.length}
          onToggleAll={() => toggleAll(ids)}
          label={plural(list.length, filter === "empty" ? "folder" : "bookmark")}
        />
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {list.length === 0 ? (
          <EmptyState
            title={
              filter === "duplicates" ? "No duplicates" : filter === "empty" ? "No empty folders" : "No bookmarks found"
            }
            body={filter === "all" && query ? `Nothing matches “${query}”.` : undefined}
          />
        ) : (
          <ul>
            {list.slice(0, limit).map((b) => (
              <li key={b.id}>
                <label className="group flex cursor-pointer items-center gap-3 px-4 py-2 hover:bg-sunken">
                  <input type="checkbox" className="checkbox" checked={selected.has(b.id)} onChange={() => toggle(b.id)} />
                  {b.isFolder ? <Icon name="folder" className="size-4 shrink-0 text-faint" /> : <Favicon url={b.url!} />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] leading-snug" title={b.title}>
                      <Highlight text={b.title || (b.url ? displayUrl(b.url) : "Untitled")} terms={terms} />
                    </p>
                    <p className="truncate text-[11.5px] leading-snug text-faint">
                      {b.url && <Highlight text={displayUrl(b.url)} terms={terms} />}
                      {b.url && b.path && " · "}
                      <span className="text-faint">{b.path || "Top level"}</span>
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-faint tabular-nums" title={fullDate(b.dateAdded)}>
                    {new Date(b.dateAdded).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "2-digit" })}
                  </span>
                  {b.url && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        chrome.tabs.create({ url: b.url });
                      }}
                      className="icon-btn -my-1 opacity-0 group-hover:opacity-100"
                      aria-label="Open"
                      title="Open"
                    >
                      <Icon name="external" className="size-3.5" />
                    </button>
                  )}
                </label>
              </li>
            ))}
            {list.length > limit && (
              <li className="p-3 text-center">
                <button type="button" onClick={() => setLimit(limit + PAGE)} className="btn btn-secondary h-8 text-xs">
                  Show more ({(list.length - limit).toLocaleString()} left)
                </button>
              </li>
            )}
          </ul>
        )}
      </div>

      {chosen.length > 0 && (
        <ActionBar selected={chosen.length} total={list.length}>
          {filter !== "empty" && (
            <button type="button" onClick={openSelected} className="btn btn-secondary">
              Open
            </button>
          )}
          <select
            value={moveTo}
            onChange={(e) => setMoveTo(e.target.value)}
            aria-label="Move to folder"
            className={cx("field h-9 max-w-40 px-2 text-xs", !moveTo && "text-muted")}
          >
            <option value="">Move to…</option>
            {movableFolders.map((f) => (
              <option key={f.id} value={f.id}>
                {folderLabel(f)}
              </option>
            ))}
          </select>
          {moveTo && (
            <button type="button" onClick={moveSelected} className="btn btn-primary">
              Move
            </button>
          )}
          <button type="button" onClick={() => setConfirming(true)} className="btn btn-danger">
            <Icon name="trash" className="size-3.5" />
            Delete
          </button>
        </ActionBar>
      )}

      {confirming && (
        <ConfirmDialog
          title={`Delete ${plural(chosen.length, "item")}?`}
          description="Bookmarks are removed from every device you sync with. This can't be undone, so export first if you're unsure."
          confirmLabel="Delete"
          progress={progress}
          onConfirm={deleteSelected}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState, type MouseEvent } from "react";
import { Icon } from "../components/Icon";
import {
  ActionBar,
  ConfirmDialog,
  EmptyState,
  Highlight,
  Pills,
  SearchField,
  SelectAllBar,
  type Tone,
} from "../components/ui";
import { cx } from "../lib/cx";
import { baseName, formatBytes, fullDate, plural, timeAgo } from "../lib/format";
import { hostnameOf, parseTerms } from "../lib/matching";
import { useSelection } from "../lib/selection";

type Item = chrome.downloads.DownloadItem;
type Filter = "all" | "large" | "old" | "missing" | "failed" | "active";
type Sort = "newest" | "largest";

const LARGE = 100 * 1024 * 1024;
const OLD = 30 * 24 * 60 * 60 * 1000;

const size = (d: Item) => (d.fileSize > 0 ? d.fileSize : d.totalBytes > 0 ? d.totalBytes : 0);
const started = (d: Item) => Date.parse(d.startTime) || 0;

function onDownloadsChanged(listener: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const fire = () => {
    clearTimeout(timer);
    timer = setTimeout(listener, 300);
  };
  const events = [chrome.downloads.onCreated, chrome.downloads.onChanged, chrome.downloads.onErased] as {
    addListener(fn: () => void): void;
    removeListener(fn: () => void): void;
  }[];
  events.forEach((e) => e.addListener(fire));
  return () => {
    clearTimeout(timer);
    events.forEach((e) => e.removeListener(fire));
  };
}

const load = () => chrome.downloads.search({ orderBy: ["-startTime"], limit: 5000 });

export function DownloadsView({ notify }: { notify: (message: string, tone?: Tone) => void }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [now, setNow] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [confirming, setConfirming] = useState(false);
  const { selected, toggle, toggleAll, clear } = useSelection<number>();

  const apply = useCallback((list: Item[]) => {
    setItems(list);
    setNow(Date.now());
  }, []);
  const reload = useCallback(() => load().then(apply), [apply]);

  useEffect(() => {
    let alive = true;
    const refresh = () => load().then((list) => alive && apply(list));
    refresh();
    const off = onDownloadsChanged(refresh);
    return () => {
      alive = false;
      off();
    };
  }, [apply]);

  const terms = useMemo(() => parseTerms(query), [query]);

  const counts = useMemo(() => {
    const all = items ?? [];
    return {
      all: all.length,
      large: all.filter((d) => size(d) >= LARGE).length,
      old: all.filter((d) => now - started(d) > OLD).length,
      missing: all.filter((d) => d.state === "complete" && !d.exists).length,
      failed: all.filter((d) => d.state === "interrupted").length,
      active: all.filter((d) => d.state === "in_progress").length,
      bytesOnDisk: all.filter((d) => d.exists && d.state === "complete").reduce((n, d) => n + size(d), 0),
    };
  }, [items, now]);

  const list = useMemo(() => {
    const filtered = (items ?? []).filter((d) => {
      if (filter === "large" && size(d) < LARGE) return false;
      if (filter === "old" && now - started(d) <= OLD) return false;
      if (filter === "missing" && !(d.state === "complete" && !d.exists)) return false;
      if (filter === "failed" && d.state !== "interrupted") return false;
      if (filter === "active" && d.state !== "in_progress") return false;
      if (!terms.length) return true;
      const hay = `${baseName(d.filename)} ${d.finalUrl || d.url}`.toLowerCase();
      return terms.some((t) => hay.includes(t));
    });
    return sort === "largest" ? filtered.sort((a, b) => size(b) - size(a)) : filtered;
  }, [items, filter, terms, sort, now]);

  const chosen = useMemo(() => list.filter((d) => selected.has(d.id)), [list, selected]);
  const deletable = chosen.filter((d) => d.state === "complete" && d.exists);

  const eraseSelected = async () => {
    for (const d of chosen) await chrome.downloads.erase({ id: d.id });
    notify(`Removed ${plural(chosen.length, "download")} from the list`);
    clear();
    reload();
  };

  const deleteFiles = async () => {
    let failed = 0;
    for (const d of deletable) {
      try {
        await chrome.downloads.removeFile(d.id);
        await chrome.downloads.erase({ id: d.id });
      } catch {
        failed++;
      }
    }
    setConfirming(false);
    clear();
    reload();
    notify(
      failed ? `Deleted ${deletable.length - failed} files, ${failed} failed` : `Deleted ${plural(deletable.length, "file")}`,
      failed ? "warning" : "success",
    );
  };

  const changeFilter = (f: Filter) => {
    setFilter(f);
    clear();
  };

  if (!items) return null;

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 px-4 pt-3 pb-3">
        <SearchField value={query} onChange={setQuery} placeholder="Search downloads by file name or site" />
        <Pills
          value={filter}
          onChange={changeFilter}
          options={[
            { value: "all", label: "All", count: counts.all },
            { value: "large", label: "Over 100 MB", count: counts.large },
            { value: "old", label: "Older than 30 days", count: counts.old },
            { value: "missing", label: "File deleted", count: counts.missing },
            { value: "failed", label: "Failed", count: counts.failed },
            ...(counts.active ? [{ value: "active" as const, label: "In progress", count: counts.active }] : []),
          ]}
        />
        <div className="flex items-center gap-3 text-xs text-muted">
          <span>{formatBytes(counts.bytesOnDisk)} of downloaded files still on disk</span>
          <label className="ml-auto flex items-center gap-1.5">
            Sort
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="field h-7 px-2 text-xs">
              <option value="newest">Newest first</option>
              <option value="largest">Largest first</option>
            </select>
          </label>
          <button type="button" onClick={() => chrome.downloads.showDefaultFolder()} className="btn btn-secondary h-7 text-xs">
            <Icon name="folder" className="size-3.5" />
            Downloads folder
          </button>
        </div>
      </div>

      {list.length > 0 && (
        <SelectAllBar
          total={list.length}
          selected={chosen.length}
          onToggleAll={() => toggleAll(list.map((d) => d.id))}
          label={plural(list.length, "download")}
        />
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {list.length === 0 ? (
          <EmptyState title="No downloads here" />
        ) : (
          <ul>
            {list.slice(0, 500).map((d) => (
              <DownloadRow key={d.id} item={d} terms={terms} now={now} checked={selected.has(d.id)} onToggle={() => toggle(d.id)} />
            ))}
          </ul>
        )}
      </div>

      {chosen.length > 0 && (
        <ActionBar selected={chosen.length} total={list.length}>
          <button type="button" onClick={eraseSelected} className="btn btn-secondary">
            Remove from list
          </button>
          <button
            type="button"
            disabled={deletable.length === 0}
            onClick={() => setConfirming(true)}
            className="btn btn-danger"
            title={deletable.length ? undefined : "None of the selected files exist on disk"}
          >
            <Icon name="trash" className="size-3.5" />
            Delete files
          </button>
        </ActionBar>
      )}

      {confirming && (
        <ConfirmDialog
          title={`Delete ${plural(deletable.length, "file")} from your computer?`}
          description={`This permanently deletes ${formatBytes(deletable.reduce((n, d) => n + size(d), 0))} of files from disk. They don't go to the Recycle Bin.`}
          confirmLabel="Delete files"
          progress={null}
          onConfirm={deleteFiles}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}

function FileIcon({ id }: { id: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    chrome.downloads
      .getFileIcon(id, { size: 16 })
      .then((url) => alive && url && setSrc(url))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [id]);
  return src ? (
    <img src={src} alt="" className="size-4 shrink-0" />
  ) : (
    <Icon name="file" className="size-4 shrink-0 text-faint" />
  );
}

function DownloadRow({
  item: d,
  terms,
  now,
  checked,
  onToggle,
}: {
  item: Item;
  terms: string[];
  now: number;
  checked: boolean;
  onToggle: () => void;
}) {
  const name = baseName(d.filename) || "Unnamed file";
  const missing = d.state === "complete" && !d.exists;
  const stop = (fn: () => unknown) => (e: MouseEvent) => {
    e.preventDefault();
    fn();
  };

  let status: string | null = null;
  if (d.state === "in_progress") status = `${Math.round((d.bytesReceived / Math.max(1, d.totalBytes)) * 100)}%`;
  else if (d.state === "interrupted") status = "Failed";
  else if (missing) status = "Deleted";

  return (
    <li>
      <label className="group flex cursor-pointer items-center gap-3 px-4 py-2 hover:bg-sunken">
        <input type="checkbox" className="checkbox" checked={checked} onChange={onToggle} />
        <FileIcon id={d.id} />
        <div className={cx("min-w-0 flex-1", missing && "text-muted")}>
          <p className={cx("truncate text-[13px] leading-snug", missing && "line-through decoration-faint")} title={d.filename}>
            <Highlight text={name} terms={terms} />
          </p>
          <p className="truncate text-[11.5px] leading-snug text-faint" title={d.finalUrl || d.url}>
            {hostnameOf(d.finalUrl || d.url) || "local"} · {formatBytes(size(d))}
          </p>
        </div>
        {status && (
          <span className={cx("shrink-0 rounded px-1.5 text-[10px] leading-4", d.state === "interrupted" ? "bg-danger-soft text-danger" : "bg-sunken text-muted")}>
            {status}
          </span>
        )}
        <span className="shrink-0 text-[11px] text-faint tabular-nums group-hover:hidden" title={fullDate(started(d))}>
          {timeAgo(started(d), now)}
        </span>
        <span className="hidden shrink-0 group-hover:flex">
          {d.state === "complete" && d.exists && (
            <>
              <button type="button" className="icon-btn" title="Open file" aria-label="Open file" onClick={stop(() => chrome.downloads.open(d.id))}>
                <Icon name="external" className="size-3.5" />
              </button>
              <button type="button" className="icon-btn" title="Show in folder" aria-label="Show in folder" onClick={stop(() => chrome.downloads.show(d.id))}>
                <Icon name="folder" className="size-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            className="icon-btn"
            title="Copy download link"
            aria-label="Copy download link"
            onClick={stop(() => navigator.clipboard.writeText(d.finalUrl || d.url))}
          >
            <Icon name="copy" className="size-3.5" />
          </button>
        </span>
      </label>
    </li>
  );
}

import { useCallback, useEffect, useMemo, useState, type FormEvent, type MouseEvent } from "react";
import { Icon } from "../components/Icon";
import { ActionBar, EmptyState, Favicon, Highlight, Pills, SearchField, SelectAllBar, type Tone } from "../components/ui";
import { cx } from "../lib/cx";
import { displayUrl, fullDate, plural, timeAgo } from "../lib/format";
import { parseTerms } from "../lib/matching";
import { useSelection } from "../lib/selection";
import {
  GROUP_COLORS,
  deleteSession,
  duplicateTabs,
  focusTab,
  getSavedSessions,
  groupBySite,
  loadTabs,
  onTabsChanged,
  restoreSession,
  saveSession,
  sleepTabs,
  ungroupAll,
  type GroupInfo,
  type SavedSession,
  type TabInfo,
  type WindowInfo,
} from "../lib/tabs";

type Filter = "all" | "duplicates" | "sleeping" | "audible" | "saved";

type Data = { windows: WindowInfo[]; groups: Map<number, GroupInfo> };

export function TabsView({ notify }: { notify: (message: string, tone?: Tone) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [now, setNow] = useState(0);
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sessionName, setSessionName] = useState("");
  const { selected, toggle, toggleAll, clear } = useSelection<number>();

  const apply = useCallback((d: Data) => {
    setData(d);
    setNow(Date.now());
  }, []);
  const reload = useCallback(() => loadTabs().then(apply), [apply]);
  const reloadSessions = useCallback(() => getSavedSessions().then(setSessions), []);

  useEffect(() => {
    let alive = true;
    loadTabs().then((d) => alive && apply(d));
    getSavedSessions().then((s) => alive && setSessions(s));
    const off = onTabsChanged(() => loadTabs().then((d) => alive && apply(d)));
    return () => {
      alive = false;
      off();
    };
  }, [apply]);

  const allTabs = useMemo(() => data?.windows.flatMap((w) => w.tabs) ?? [], [data]);
  const dupes = useMemo(() => duplicateTabs(allTabs), [allTabs]);
  const dupeIds = useMemo(() => new Set(dupes.map((t) => t.id)), [dupes]);
  const terms = useMemo(() => parseTerms(query), [query]);

  const visible = useCallback(
    (t: TabInfo) => {
      if (filter === "duplicates" && !dupeIds.has(t.id)) return false;
      if (filter === "sleeping" && !t.discarded) return false;
      if (filter === "audible" && !t.audible && !t.muted) return false;
      if (!terms.length) return true;
      const hay = `${t.title} ${t.url}`.toLowerCase();
      return terms.some((term) => hay.includes(term));
    },
    [filter, dupeIds, terms],
  );

  const windows = useMemo(
    () => (data?.windows ?? []).map((w) => ({ ...w, tabs: w.tabs.filter(visible) })).filter((w) => w.tabs.length),
    [data, visible],
  );
  const shown = useMemo(() => windows.flatMap((w) => w.tabs), [windows]);
  const chosen = useMemo(() => shown.filter((t) => selected.has(t.id)), [shown, selected]);

  const changeFilter = (f: Filter) => {
    setFilter(f);
    clear();
  };

  const run = async (label: string, action: () => Promise<unknown>) => {
    try {
      await action();
    } catch (err) {
      notify(`${label} failed: ${err instanceof Error ? err.message : err}`, "error");
    }
    clear();
    reload();
  };

  const closeTabs = (tabs: TabInfo[]) =>
    run("Close", async () => {
      await chrome.tabs.remove(tabs.map((t) => t.id));
      notify(`Closed ${plural(tabs.length, "tab")}`);
    });

  const sleep = (tabs: TabInfo[]) =>
    run("Sleep", async () => {
      const n = await sleepTabs(tabs);
      notify(n ? `Put ${plural(n, "tab")} to sleep` : "Nothing to put to sleep");
    });

  const groupSelected = () =>
    run("Group", async () => {
      const byWindow = new Map<number, TabInfo[]>();
      for (const t of chosen) byWindow.set(t.windowId, [...(byWindow.get(t.windowId) ?? []), t]);
      for (const [windowId, tabs] of byWindow) {
        await chrome.tabs.group({ tabIds: tabs.map((t) => t.id) as [number, ...number[]], createProperties: { windowId } });
      }
      notify(`Grouped ${plural(chosen.length, "tab")}`);
    });

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    const current = data?.windows.find((w) => w.focused) ?? data?.windows[0];
    if (!current) return;
    const name = sessionName.trim() || new Date().toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    const s = await saveSession(name, current.tabs);
    setSessionName("");
    reloadSessions();
    notify(`Saved “${s.name}” (${plural(s.tabs.length, "tab")})`);
  };

  const saveAllWindows = async () => {
    const name = sessionName.trim() || `All windows · ${new Date().toLocaleDateString()}`;
    const s = await saveSession(name, allTabs);
    setSessionName("");
    reloadSessions();
    notify(`Saved “${s.name}” (${plural(s.tabs.length, "tab")})`);
  };

  if (!data) return null;

  const sleepingCount = allTabs.filter((t) => t.discarded).length;
  const audibleCount = allTabs.filter((t) => t.audible || t.muted).length;

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 px-4 pt-3 pb-3">
        {filter !== "saved" && <SearchField value={query} onChange={setQuery} placeholder="Search open tabs" />}
        <Pills
          value={filter}
          onChange={changeFilter}
          options={[
            { value: "all", label: "All tabs", count: allTabs.length },
            { value: "duplicates", label: "Duplicates", count: dupes.length },
            { value: "sleeping", label: "Sleeping", count: sleepingCount },
            { value: "audible", label: "Playing sound", count: audibleCount },
            { value: "saved", label: "Saved sessions", count: sessions.length },
          ]}
        />
        {filter !== "saved" && (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!dupes.length} onClick={() => closeTabs(dupes)} className="btn btn-secondary h-8 text-xs">
              <Icon name="copy" className="size-3.5" />
              Close {dupes.length || ""} duplicates
            </button>
            <button type="button" onClick={() => sleep(allTabs)} className="btn btn-secondary h-8 text-xs" title="Unload background tabs to free memory">
              <Icon name="moon" className="size-3.5" />
              Sleep background tabs
            </button>
            <button
              type="button"
              onClick={() => run("Group", async () => notify(`Made ${plural(await groupBySite(data.windows), "group")}`))}
              className="btn btn-secondary h-8 text-xs"
            >
              <Icon name="tabs" className="size-3.5" />
              Group by site
            </button>
            <button type="button" onClick={() => run("Ungroup", () => ungroupAll(allTabs))} className="btn btn-secondary h-8 text-xs">
              Ungroup all
            </button>
          </div>
        )}
      </div>

      {filter === "saved" ? (
        <SavedSessions
          sessions={sessions}
          name={sessionName}
          onName={setSessionName}
          onSave={onSave}
          onSaveAll={saveAllWindows}
          onRestore={(s) => restoreSession(s)}
          onDelete={async (s) => {
            await deleteSession(s.id);
            reloadSessions();
            notify(`Deleted “${s.name}”`);
          }}
        />
      ) : (
        <>
          {shown.length > 0 && (
            <SelectAllBar
              total={shown.length}
              selected={chosen.length}
              onToggleAll={() => toggleAll(shown.map((t) => t.id))}
              label={`${plural(shown.length, "tab")} in ${plural(windows.length, "window")}`}
            />
          )}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {shown.length === 0 ? (
              <EmptyState title="No tabs here" />
            ) : (
              windows.map((w, i) => (
                <section key={w.id}>
                  <h3 className="sticky top-0 z-10 flex items-center gap-2 bg-canvas px-4 pt-3 pb-1.5 text-xs font-medium text-muted">
                    Window {i + 1}
                    {w.focused && <span className="rounded bg-accent-soft px-1.5 text-[10px] text-accent">current</span>}
                    {w.incognito && <span className="rounded bg-sunken px-1.5 text-[10px]">incognito</span>}
                    <span className="font-normal text-faint">{plural(w.tabs.length, "tab")}</span>
                  </h3>
                  <ul>
                    {w.tabs.map((t) => (
                      <TabRow
                        key={t.id}
                        tab={t}
                        group={data.groups.get(t.groupId)}
                        terms={terms}
                        now={now}
                        checked={selected.has(t.id)}
                        onToggle={() => toggle(t.id)}
                        notify={notify}
                        onChanged={reload}
                      />
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>
          {chosen.length > 0 && (
            <ActionBar selected={chosen.length} total={shown.length}>
              <button type="button" onClick={groupSelected} className="btn btn-secondary">
                Group
              </button>
              <button type="button" onClick={() => sleep(chosen)} className="btn btn-secondary">
                Sleep
              </button>
              <button type="button" onClick={() => closeTabs(chosen)} className="btn btn-danger">
                Close
              </button>
            </ActionBar>
          )}
        </>
      )}
    </div>
  );
}

function TabRow({
  tab,
  group,
  terms,
  now,
  checked,
  onToggle,
  notify,
  onChanged,
}: {
  tab: TabInfo;
  group?: GroupInfo;
  terms: string[];
  now: number;
  checked: boolean;
  onToggle: () => void;
  notify: (message: string, tone?: Tone) => void;
  onChanged: () => void;
}) {
  const act = (fn: () => Promise<unknown>) => (e: MouseEvent) => {
    e.preventDefault();
    fn()
      .catch((err) => notify(String(err?.message ?? err), "error"))
      .finally(onChanged);
  };

  return (
    <li>
      <label className={cx("group flex cursor-pointer items-center gap-3 px-4 py-1.5 hover:bg-sunken", tab.discarded && "text-muted")}>
        <input type="checkbox" className="checkbox" checked={checked} onChange={onToggle} />
        {tab.url ? <Favicon url={tab.url} /> : <Icon name="file" className="size-4 shrink-0 text-faint" />}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[13px] leading-snug">
            {group && (
              <span
                className="max-w-28 shrink-0 truncate rounded px-1.5 text-[10px] leading-4 font-medium text-white"
                style={{ background: GROUP_COLORS[group.color] ?? GROUP_COLORS.grey }}
                title={`Group: ${group.title}`}
              >
                {group.title}
              </span>
            )}
            <span className="truncate" title={tab.title}>
              <Highlight text={tab.title} terms={terms} />
            </span>
          </p>
          <p className="truncate text-[11.5px] leading-snug text-faint">
            <Highlight text={displayUrl(tab.url)} terms={terms} />
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-faint group-hover:hidden">
          {tab.pinned && <Icon name="pin" className="size-3.5" aria-label="Pinned" />}
          {tab.audible && !tab.muted && <span title="Playing sound">♪</span>}
          {tab.muted && <Icon name="mute" className="size-3.5" />}
          {tab.discarded && <span title="Sleeping">zZ</span>}
          {tab.active ? (
            <span className="text-accent">open</span>
          ) : (
            tab.lastAccessed > 0 && <span title={fullDate(tab.lastAccessed)}>{timeAgo(tab.lastAccessed, now)}</span>
          )}
        </span>
        <span className="hidden shrink-0 group-hover:flex">
          <button type="button" className="icon-btn" title="Go to tab" aria-label="Go to tab" onClick={act(() => focusTab(tab))}>
            <Icon name="arrowRight" className="size-3.5" />
          </button>
          <button
            type="button"
            className={cx("icon-btn", tab.pinned && "text-ink")}
            title={tab.pinned ? "Unpin" : "Pin"}
            aria-label={tab.pinned ? "Unpin" : "Pin"}
            onClick={act(() => chrome.tabs.update(tab.id, { pinned: !tab.pinned }))}
          >
            <Icon name="pin" className="size-3.5" />
          </button>
          <button
            type="button"
            className={cx("icon-btn", tab.muted && "text-ink")}
            title={tab.muted ? "Unmute" : "Mute"}
            aria-label={tab.muted ? "Unmute" : "Mute"}
            onClick={act(() => chrome.tabs.update(tab.id, { muted: !tab.muted }))}
          >
            <Icon name="mute" className="size-3.5" />
          </button>
          <button
            type="button"
            className="icon-btn hover:text-danger"
            title="Close tab"
            aria-label="Close tab"
            onClick={act(() => chrome.tabs.remove(tab.id))}
          >
            <Icon name="x" className="size-3.5" />
          </button>
        </span>
      </label>
    </li>
  );
}

function SavedSessions({
  sessions,
  name,
  onName,
  onSave,
  onSaveAll,
  onRestore,
  onDelete,
}: {
  sessions: SavedSession[];
  name: string;
  onName: (v: string) => void;
  onSave: (e: FormEvent) => void;
  onSaveAll: () => void;
  onRestore: (s: SavedSession) => void;
  onDelete: (s: SavedSession) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
      <form onSubmit={onSave} className="flex gap-2">
        <input
          value={name}
          onChange={(e) => onName(e.target.value)}
          placeholder="Session name (optional)"
          aria-label="Session name"
          className="field min-w-0 flex-1"
        />
        <button type="submit" className="btn btn-primary">
          <Icon name="save" className="size-3.5" />
          Save this window
        </button>
        <button type="button" onClick={onSaveAll} className="btn btn-secondary">
          Save all
        </button>
      </form>
      <p className="mt-1.5 text-[11px] text-faint">Saves the addresses of open tabs so you can reopen them later in a new window.</p>

      {sessions.length === 0 ? (
        <EmptyState title="No saved sessions" body="Save a window before closing it to pick up where you left off." />
      ) : (
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
          {sessions.map((s) => (
            <li key={s.id}>
              <div className="group flex items-center gap-3 px-3 py-2">
                <button
                  type="button"
                  onClick={() => setOpen(open === s.id ? null : s.id)}
                  aria-expanded={open === s.id}
                  className="focus-ring flex min-w-0 flex-1 items-center gap-2 rounded text-left"
                >
                  <Icon name="chevron" className={cx("size-3.5 shrink-0 text-faint transition-transform", open !== s.id && "-rotate-90")} />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px]">{s.name}</span>
                    <span className="block text-[11px] text-faint">
                      {plural(s.tabs.length, "tab")} · {fullDate(s.createdAt)}
                    </span>
                  </span>
                </button>
                <button type="button" onClick={() => onRestore(s)} className="btn btn-secondary h-7 text-xs">
                  Open
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(s)}
                  className="icon-btn hover:text-danger"
                  aria-label={`Delete ${s.name}`}
                  title="Delete"
                >
                  <Icon name="trash" className="size-3.5" />
                </button>
              </div>
              {open === s.id && (
                <ul className="border-t border-line bg-canvas py-1">
                  {s.tabs.map((t, i) => (
                    <li key={i} className="flex items-center gap-2.5 px-4 py-1 text-xs">
                      <Favicon url={t.url} className="size-3.5" />
                      <button
                        type="button"
                        onClick={() => chrome.tabs.create({ url: t.url })}
                        className="min-w-0 truncate text-left hover:underline"
                        title={t.url}
                      >
                        {t.title || t.url}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

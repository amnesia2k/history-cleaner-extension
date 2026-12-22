import { hostnameOf } from "./matching";

export interface TabInfo {
  id: number;
  windowId: number;
  index: number;
  url: string;
  title: string;
  host: string;
  pinned: boolean;
  active: boolean;
  discarded: boolean;
  audible: boolean;
  muted: boolean;
  groupId: number;
  lastAccessed: number;
}

export interface WindowInfo {
  id: number;
  focused: boolean;
  incognito: boolean;
  tabs: TabInfo[];
}

export interface GroupInfo {
  id: number;
  title: string;
  color: string;
}

export const GROUP_COLORS: Record<string, string> = {
  grey: "#5f6368",
  blue: "#1a73e8",
  red: "#d93025",
  yellow: "#e8a600",
  green: "#188038",
  pink: "#d01884",
  purple: "#a142f4",
  cyan: "#007b83",
  orange: "#fa903e",
};

export async function loadTabs(): Promise<{ windows: WindowInfo[]; groups: Map<number, GroupInfo> }> {
  const [wins, groups] = await Promise.all([
    chrome.windows.getAll({ populate: true }),
    chrome.tabGroups.query({}),
  ]);
  const windows = wins
    .filter((w) => w.type === "normal" && w.id !== undefined)
    .map((w) => ({
      id: w.id!,
      focused: w.focused,
      incognito: w.incognito,
      tabs: (w.tabs ?? [])
        .filter((t) => t.id !== undefined)
        .map((t) => ({
          id: t.id!,
          windowId: t.windowId,
          index: t.index,
          url: t.url ?? t.pendingUrl ?? "",
          title: t.title || t.url || "New tab",
          host: hostnameOf(t.url),
          pinned: t.pinned,
          active: t.active,
          discarded: t.discarded,
          audible: !!t.audible,
          muted: !!t.mutedInfo?.muted,
          groupId: t.groupId,
          lastAccessed: (t as { lastAccessed?: number }).lastAccessed ?? 0,
        })),
    }))
    .sort((a, b) => Number(b.focused) - Number(a.focused));
  return {
    windows,
    groups: new Map(groups.map((g) => [g.id, { id: g.id, title: g.title || "Untitled group", color: g.color }])),
  };
}

function dedupeKey(url: string): string {
  return url.replace(/#.*$/, "").replace(/\/+$/, "");
}

/** Duplicate tabs to close: keeps the active (or first) tab of each URL. */
export function duplicateTabs(tabs: TabInfo[]): TabInfo[] {
  const groups = new Map<string, TabInfo[]>();
  for (const t of tabs) {
    if (!t.url || t.url.startsWith("chrome://newtab")) continue;
    const key = dedupeKey(t.url);
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  const extra: TabInfo[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const keep = group.find((t) => t.active) ?? group.find((t) => t.pinned) ?? group[0];
    extra.push(...group.filter((t) => t !== keep));
  }
  return extra;
}

/** Puts tabs from the same site (2+ per window) into a named group. */
export async function groupBySite(windows: WindowInfo[]): Promise<number> {
  let made = 0;
  for (const win of windows) {
    const byHost = new Map<string, number[]>();
    for (const t of win.tabs) {
      if (t.pinned || !t.host) continue;
      byHost.set(t.host, [...(byHost.get(t.host) ?? []), t.id]);
    }
    for (const [host, tabIds] of byHost) {
      if (tabIds.length < 2) continue;
      const groupId = await chrome.tabs.group({ tabIds: tabIds as [number, ...number[]], createProperties: { windowId: win.id } });
      await chrome.tabGroups.update(groupId, { title: host });
      made++;
    }
  }
  return made;
}

export async function ungroupAll(tabs: TabInfo[]): Promise<void> {
  const ids = tabs.filter((t) => t.groupId !== -1).map((t) => t.id);
  if (ids.length) await chrome.tabs.ungroup(ids as [number, ...number[]]);
}

/** Frees memory for tabs you aren't looking at. The tab reloads when you click it. */
export async function sleepTabs(tabs: TabInfo[]): Promise<number> {
  let slept = 0;
  for (const t of tabs) {
    if (t.active || t.discarded || t.audible) continue;
    try {
      await chrome.tabs.discard(t.id);
      slept++;
    } catch {
      /* some tabs (e.g. chrome:// pages) can't be discarded */
    }
  }
  return slept;
}

export async function focusTab(t: TabInfo): Promise<void> {
  await chrome.tabs.update(t.id, { active: true });
  await chrome.windows.update(t.windowId, { focused: true });
}

// --- Saved sessions -------------------------------------------------------

export interface SavedSession {
  id: string;
  name: string;
  createdAt: number;
  tabs: { url: string; title: string; pinned: boolean }[];
}

const SESSIONS_KEY = "savedSessions";

export async function getSavedSessions(): Promise<SavedSession[]> {
  const data = await chrome.storage.local.get(SESSIONS_KEY);
  return (data[SESSIONS_KEY] as SavedSession[] | undefined) ?? [];
}

export async function saveSession(name: string, tabs: TabInfo[]): Promise<SavedSession> {
  const session: SavedSession = {
    id: crypto.randomUUID(),
    name,
    createdAt: Date.now(),
    tabs: tabs.filter((t) => /^(https?|file|ftp):/.test(t.url)).map((t) => ({ url: t.url, title: t.title, pinned: t.pinned })),
  };
  await chrome.storage.local.set({ [SESSIONS_KEY]: [session, ...(await getSavedSessions())] });
  return session;
}

export async function deleteSession(id: string): Promise<void> {
  await chrome.storage.local.set({ [SESSIONS_KEY]: (await getSavedSessions()).filter((s) => s.id !== id) });
}

export async function restoreSession(session: SavedSession): Promise<void> {
  const win = await chrome.windows.create({ url: session.tabs.map((t) => t.url), focused: true });
  const created = win?.tabs ?? [];
  for (const [i, t] of session.tabs.entries()) {
    if (t.pinned && created[i]?.id !== undefined) await chrome.tabs.update(created[i].id!, { pinned: true });
  }
}

/** Debounced subscription to tab and group changes. */
export function onTabsChanged(listener: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const fire = () => {
    clearTimeout(timer);
    timer = setTimeout(listener, 200);
  };
  const events = [
    chrome.tabs.onCreated,
    chrome.tabs.onRemoved,
    chrome.tabs.onUpdated,
    chrome.tabs.onMoved,
    chrome.tabs.onAttached,
    chrome.tabs.onDetached,
    chrome.tabs.onActivated,
    chrome.tabs.onReplaced,
    chrome.tabGroups.onUpdated,
    chrome.tabGroups.onRemoved,
  ] as { addListener(fn: () => void): void; removeListener(fn: () => void): void }[];
  events.forEach((e) => e.addListener(fire));
  return () => {
    clearTimeout(timer);
    events.forEach((e) => e.removeListener(fire));
  };
}

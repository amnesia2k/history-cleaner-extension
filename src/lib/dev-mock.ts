/**
 * In-memory stand-in for the chrome.* APIs the popup uses, so `bun run dev` works in a normal
 * browser tab. Only loaded in development; never shipped in the extension build.
 */

type Listener = (changes: Record<string, unknown>, area: string) => void;

const SITES: [string, string[]][] = [
  ["github.com", ["Pull requests", "Issues · vitejs/vite", "react/react: The library for web and native UIs"]],
  ["www.youtube.com", ["Lo-fi beats to study to - YouTube", "How Chrome extensions work - YouTube", "YouTube"]],
  ["www.reddit.com", ["r/webdev", "r/chrome_extensions", "Reddit - Dive into anything"]],
  ["news.ycombinator.com", ["Hacker News", "Ask HN: What are you working on?"]],
  ["stackoverflow.com", ["How to use chrome.history API - Stack Overflow", "TypeScript generics question"]],
  ["docs.google.com", ["Project plan - Google Docs", "Budget 2026 - Google Sheets"]],
  ["x.com", ["Home / X", "Notifications / X"]],
  ["www.amazon.com", ["Amazon.com: Mechanical keyboard", "Your Orders"]],
  ["en.wikipedia.org", ["Web browser - Wikipedia", "History of the Internet - Wikipedia"]],
  ["www.netflix.com", ["Netflix", "Browse - Netflix"]],
];

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const now = Date.now();
let history: chrome.history.HistoryItem[] = SITES.flatMap(([host, titles]) =>
  titles.map((title, i) => ({
    id: `${host}-${i}`,
    url: `https://${host}/${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    title,
    lastVisitTime: now - Math.floor(rand() * 40 * 24 * 3600 * 1000),
    visitCount: 1 + Math.floor(rand() * 40),
  })),
);

const listeners = new Set<Listener>();
let devAccess = false;
const areas: Record<string, Record<string, unknown>> = { sync: {}, local: {} };

function storageArea(name: "sync" | "local") {
  return {
    async get(keys: string[]) {
      return Object.fromEntries(keys.filter((k) => k in areas[name]).map((k) => [k, areas[name][k]]));
    },
    async set(items: Record<string, unknown>) {
      Object.assign(areas[name], structuredClone(items));
      listeners.forEach((l) => l(items, name));
    },
  };
}

const mock = {
  history: {
    async search({ startTime = 0 }: { startTime?: number }) {
      return history.filter((h) => (h.lastVisitTime ?? 0) >= startTime);
    },
    async deleteUrl({ url }: { url: string }) {
      await new Promise((r) => setTimeout(r, 15));
      history = history.filter((h) => h.url !== url);
    },
  },
  storage: {
    sync: storageArea("sync"),
    local: storageArea("local"),
    onChanged: {
      addListener: (l: Listener) => listeners.add(l),
      removeListener: (l: Listener) => listeners.delete(l),
    },
  },
  tabs: {
    async query() {
      return [{ url: "https://github.com/amnesia2k/history-cleaner-extension" }];
    },
    async create({ url }: { url: string }) {
      window.open(url, "_blank");
    },
  },
  permissions: {
    contains: async () => devAccess,
    request: async () => (devAccess = true),
    remove: async () => !(devAccess = false),
  },
  sessions: {
    async getDevices() {
      const t = Math.floor(now / 1000);
      return [
        {
          deviceName: "Pixel 8",
          sessions: [
            {
              lastModified: t - 240,
              window: {
                tabs: [
                  { url: "https://www.youtube.com/watch?v=abc", title: "Lo-fi beats to study to - YouTube" },
                  { url: "https://www.reddit.com/r/android", title: "r/Android" },
                  { url: "https://www.instagram.com/", title: "Instagram" },
                ],
              },
            },
          ],
        },
        {
          deviceName: "Work laptop",
          sessions: [
            {
              lastModified: t - 3 * 86400,
              window: { tabs: [{ url: "https://mail.google.com/mail/u/0/", title: "Inbox - Gmail" }] },
            },
          ],
        },
      ];
    },
    async getRecentlyClosed() {
      return [];
    },
    MAX_SESSION_RESULTS: 25,
    onChanged: { addListener() {}, removeListener() {} },
  },
  bookmarks: {
    async getTree() {
      const bm = (id: string, title: string, url: string) => ({ id, title, url, dateAdded: now - Number(id) * 86400000 });
      return [
        {
          id: "0",
          title: "",
          children: [
            {
              id: "1",
              title: "Bookmarks bar",
              children: [
                bm("10", "GitHub", "https://github.com/"),
                bm("11", "GitHub", "https://github.com"),
                { id: "12", title: "Work", children: [bm("13", "Docs", "https://docs.google.com/")] },
                { id: "14", title: "Old stuff", children: [] },
              ],
            },
            { id: "2", title: "Other bookmarks", children: [bm("20", "Hacker News", "https://news.ycombinator.com/")] },
          ],
        },
      ];
    },
  },
  runtime: {
    id: "dev",
    getURL: (path: string) => new URL(path, location.origin).toString(),
    async sendMessage() {
      return { ok: true, deleted: 0 };
    },
  },
};

/** Any API not mocked above resolves to an empty list and ignores listeners. */
function stub(): unknown {
  return new Proxy(() => Promise.resolve([]), {
    get: (_t, prop) => (prop === "then" ? undefined : prop === "addListener" || prop === "removeListener" ? () => {} : stub()),
  });
}
const withStubs = <T extends object>(obj: T): T =>
  new Proxy(obj, { get: (t, p) => (p in t ? withStubs2(Reflect.get(t, p)) : stub()) });
const withStubs2 = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? withStubs(v) : v);

Object.assign(globalThis, { chrome: withStubs(mock) });

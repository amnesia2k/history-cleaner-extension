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
import { cx } from "../lib/cx";
import { fullDate, plural } from "../lib/format";
import { parseTerms } from "../lib/matching";
import { useSelection } from "../lib/selection";

type Cookie = chrome.cookies.Cookie;

interface Site {
  site: string;
  cookies: Cookie[];
}

const KEEP_KEY = "keptCookieSites";
const SECOND_LEVEL = new Set(["co", "com", "org", "net", "gov", "ac", "edu", "ne", "or", "go"]);

/** Approximates the registrable domain: "accounts.google.com" -> "google.com", "a.b.co.uk" -> "b.co.uk". */
function siteOf(domain: string): string {
  const parts = domain.replace(/^\./, "").replace(/^www\./, "").split(".");
  if (parts.length <= 2) return parts.join(".");
  const take = parts.at(-1)!.length === 2 && SECOND_LEVEL.has(parts.at(-2)!) ? 3 : 2;
  return parts.slice(-take).join(".");
}

async function removeCookie(c: Cookie): Promise<void> {
  const host = c.domain.replace(/^\./, "");
  await chrome.cookies.remove({
    url: `http${c.secure ? "s" : ""}://${host}${c.path}`,
    name: c.name,
    storeId: c.storeId,
    ...(c.partitionKey ? { partitionKey: c.partitionKey } : {}),
  });
}

function onCookiesChanged(listener: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const fire = () => {
    clearTimeout(timer);
    timer = setTimeout(listener, 400);
  };
  chrome.cookies.onChanged.addListener(fire);
  return () => {
    clearTimeout(timer);
    chrome.cookies.onChanged.removeListener(fire);
  };
}

async function loadSites(): Promise<Site[]> {
  const cookies = await chrome.cookies.getAll({});
  const map = new Map<string, Cookie[]>();
  for (const c of cookies) {
    const site = siteOf(c.domain);
    map.set(site, [...(map.get(site) ?? []), c]);
  }
  return [...map].map(([site, list]) => ({ site, cookies: list })).sort((a, b) => b.cookies.length - a.cookies.length);
}

export function CookiesView({ notify }: { notify: (message: string, tone?: Tone) => void }) {
  const [sites, setSites] = useState<Site[] | null>(null);
  const [kept, setKept] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "kept" | "others">("all");
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | { title: string; sites: Site[] }>(null);
  const { selected, toggle, toggleAll, clear } = useSelection<string>();

  const reload = useCallback(() => loadSites().then(setSites), []);

  useEffect(() => {
    let alive = true;
    loadSites().then((s) => alive && setSites(s));
    chrome.storage.sync.get(KEEP_KEY).then((d) => alive && setKept((d[KEEP_KEY] as string[] | undefined) ?? []));
    const off = onCookiesChanged(() => loadSites().then((s) => alive && setSites(s)));
    return () => {
      alive = false;
      off();
    };
  }, []);

  const keptSet = useMemo(() => new Set(kept), [kept]);
  const terms = useMemo(() => parseTerms(query), [query]);

  const list = useMemo(
    () =>
      (sites ?? []).filter((s) => {
        if (filter === "kept" && !keptSet.has(s.site)) return false;
        if (filter === "others" && keptSet.has(s.site)) return false;
        return !terms.length || terms.some((t) => s.site.includes(t));
      }),
    [sites, filter, keptSet, terms],
  );

  const chosen = useMemo(() => list.filter((s) => selected.has(s.site)), [list, selected]);
  const totalCookies = (sites ?? []).reduce((n, s) => n + s.cookies.length, 0);
  const others = (sites ?? []).filter((s) => !keptSet.has(s.site));

  const toggleKeep = async (site: string) => {
    const next = keptSet.has(site) ? kept.filter((s) => s !== site) : [...kept, site];
    setKept(next);
    await chrome.storage.sync.set({ [KEEP_KEY]: next });
  };

  const deleteSites = async (targets: Site[]) => {
    let removed = 0;
    for (const s of targets) {
      for (const c of s.cookies) {
        try {
          await removeCookie(c);
          removed++;
        } catch {
          /* already gone */
        }
      }
    }
    setConfirm(null);
    clear();
    reload();
    notify(`Deleted ${plural(removed, "cookie")} from ${plural(targets.length, "site")}`);
  };

  if (!sites) return null;

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 px-4 pt-3 pb-3">
        <SearchField value={query} onChange={setQuery} placeholder="Search sites" />
        <div className="flex flex-wrap items-center gap-2">
          <Pills
            value={filter}
            onChange={(f) => {
              setFilter(f);
              clear();
            }}
            options={[
              { value: "all", label: "All sites", count: sites.length },
              { value: "kept", label: "Kept", count: kept.filter((k) => sites.some((s) => s.site === k)).length },
              { value: "others", label: "Not kept", count: others.length },
            ]}
          />
          <button
            type="button"
            disabled={!others.length}
            onClick={() => setConfirm({ title: `Delete cookies for ${plural(others.length, "site")}?`, sites: others })}
            className="btn btn-secondary ml-auto h-7 text-xs"
          >
            Delete all except kept
          </button>
        </div>
        <p className="text-[11px] text-faint">
          {plural(totalCookies, "cookie")} from {plural(sites.length, "site")}. Mark sites you want to stay signed in to with{" "}
          <Icon name="star" className="inline size-3 align-[-2px]" />, then clear the rest.
        </p>
      </div>

      {list.length > 0 && (
        <SelectAllBar
          total={list.length}
          selected={chosen.length}
          onToggleAll={() => toggleAll(list.map((s) => s.site))}
          label={plural(list.length, "site")}
        />
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {list.length === 0 ? (
          <EmptyState title="No cookies here" />
        ) : (
          <ul>
            {list.map((s) => {
              const isKept = keptSet.has(s.site);
              const isOpen = open === s.site;
              return (
                <li key={s.site} className="border-b border-line/60 last:border-0">
                  <div className="group flex items-center gap-3 px-4 py-2 hover:bg-sunken">
                    <input
                      type="checkbox"
                      className="checkbox"
                      checked={selected.has(s.site)}
                      onChange={() => toggle(s.site)}
                      aria-label={`Select ${s.site}`}
                    />
                    <Favicon url={`https://${s.site}`} />
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : s.site)}
                      aria-expanded={isOpen}
                      className="focus-ring min-w-0 flex-1 rounded text-left"
                    >
                      <span className="block truncate text-[13px]">
                        <Highlight text={s.site} terms={terms} />
                      </span>
                      <span className="block text-[11.5px] text-faint">{plural(s.cookies.length, "cookie")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleKeep(s.site)}
                      aria-pressed={isKept}
                      title={isKept ? "Kept: won't be deleted by “Delete all except kept”" : "Keep this site"}
                      aria-label={isKept ? `Stop keeping ${s.site}` : `Keep ${s.site}`}
                      className={cx("icon-btn", isKept ? "text-ink" : "opacity-0 group-hover:opacity-100")}
                    >
                      <Icon name="star" className="size-3.5" fill={isKept ? "currentColor" : "none"} />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSites([s])}
                      className="icon-btn opacity-0 group-hover:opacity-100 hover:text-danger"
                      title="Delete this site's cookies"
                      aria-label={`Delete cookies for ${s.site}`}
                    >
                      <Icon name="trash" className="size-3.5" />
                    </button>
                  </div>
                  {isOpen && (
                    <ul className="bg-canvas pb-2 pl-14">
                      {s.cookies.map((c) => (
                        <li key={`${c.domain}${c.path}${c.name}${c.storeId}`} className="group/c flex items-center gap-3 py-1 pr-4 text-xs">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium" title={c.value}>
                              {c.name || "(no name)"}
                            </span>
                            <span className="block truncate text-[11px] text-faint">
                              {c.domain}
                              {c.path !== "/" && c.path} ·{" "}
                              {c.session || !c.expirationDate ? "until you close Chrome" : `expires ${fullDate(c.expirationDate * 1000)}`}
                              {c.secure && " · secure"}
                              {c.httpOnly && " · HttpOnly"}
                              {c.partitionKey && " · partitioned"}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => removeCookie(c).then(reload)}
                            className="icon-btn opacity-0 group-hover/c:opacity-100 hover:text-danger"
                            aria-label={`Delete cookie ${c.name}`}
                            title="Delete cookie"
                          >
                            <Icon name="x" className="size-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {chosen.length > 0 && (
        <ActionBar selected={chosen.length} total={list.length}>
          <button
            type="button"
            onClick={() => setConfirm({ title: `Delete cookies for ${plural(chosen.length, "site")}?`, sites: chosen })}
            className="btn btn-danger"
          >
            <Icon name="trash" className="size-3.5" />
            Delete cookies
          </button>
        </ActionBar>
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          description="You'll be signed out of these sites and lose their saved settings."
          confirmLabel="Delete"
          progress={null}
          onConfirm={() => deleteSites(confirm.sites)}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  );
}

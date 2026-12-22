import { useCallback, useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { EmptyState, Favicon, type Tone } from "../components/ui";
import { displayUrl, fullDate, plural, timeAgo } from "../lib/format";

type Session = chrome.sessions.Session;

async function load(): Promise<Session[]> {
  return chrome.sessions.getRecentlyClosed({ maxResults: chrome.sessions.MAX_SESSION_RESULTS });
}

export function RecentView({ notify }: { notify: (message: string, tone?: Tone) => void }) {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [now, setNow] = useState(0);

  const apply = useCallback((list: Session[]) => {
    setSessions(list);
    setNow(Date.now());
  }, []);

  useEffect(() => {
    let alive = true;
    const refresh = () => load().then((list) => alive && apply(list));
    refresh();
    chrome.sessions.onChanged.addListener(refresh);
    return () => {
      alive = false;
      chrome.sessions.onChanged.removeListener(refresh);
    };
  }, [apply]);

  const restore = async (s: Session) => {
    const id = s.tab?.sessionId ?? s.window?.sessionId;
    try {
      await chrome.sessions.restore(id);
    } catch (err) {
      notify(`Couldn't reopen: ${err instanceof Error ? err.message : err}`, "error");
    }
  };

  if (!sessions) return null;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-4 pt-3 pb-3">
        <p className="flex-1 text-xs text-muted">Tabs and windows you closed recently. Chrome keeps the last {chrome.sessions.MAX_SESSION_RESULTS}.</p>
        {sessions.length > 0 && (
          <button type="button" onClick={() => chrome.sessions.restore()} className="btn btn-secondary h-7 text-xs">
            <Icon name="undo" className="size-3.5" />
            Reopen last closed
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto border-t border-line">
        {sessions.length === 0 ? (
          <EmptyState title="Nothing closed recently" />
        ) : (
          <ul>
            {sessions.map((s, i) => {
              const closedAt = s.lastModified * 1000;
              if (s.tab) {
                const url = s.tab.url ?? "";
                return (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => restore(s)}
                      className="focus-ring group flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-sunken"
                    >
                      {url ? <Favicon url={url} /> : <Icon name="file" className="size-4 text-faint" />}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px]">{s.tab.title || url}</span>
                        <span className="block truncate text-[11.5px] text-faint">{displayUrl(url)}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-faint group-hover:hidden" title={fullDate(closedAt)}>
                        {timeAgo(closedAt, now)}
                      </span>
                      <span className="hidden shrink-0 text-xs text-muted group-hover:inline">Reopen</span>
                    </button>
                  </li>
                );
              }
              const tabs = s.window?.tabs ?? [];
              return (
                <li key={i} className="border-y border-line/60 bg-canvas">
                  <button
                    type="button"
                    onClick={() => restore(s)}
                    className="focus-ring group flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-sunken"
                  >
                    <Icon name="tabs" className="size-4 shrink-0 text-faint" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium">Window with {plural(tabs.length, "tab")}</span>
                      <span className="block truncate text-[11.5px] text-faint">
                        {tabs
                          .slice(0, 4)
                          .map((t) => t.title || displayUrl(t.url ?? ""))
                          .join(" · ")}
                        {tabs.length > 4 && ` · +${tabs.length - 4} more`}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11px] text-faint group-hover:hidden" title={fullDate(closedAt)}>
                      {timeAgo(closedAt, now)}
                    </span>
                    <span className="hidden shrink-0 text-xs text-muted group-hover:inline">Reopen window</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

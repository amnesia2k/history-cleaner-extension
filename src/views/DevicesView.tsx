import { useCallback, useEffect, useState } from "react";
import { Icon } from "../components/Icon";
import { Favicon, type Tone } from "../components/ui";
import { cx } from "../lib/cx";
import {
  getDevices,
  hasDeviceAccess,
  onDevicesChanged,
  requestDeviceAccess,
  revokeDeviceAccess,
  type RemoteDevice,
  type RemoteTab,
} from "../lib/devices";
import { displayUrl, fullDate, plural, timeAgo } from "../lib/format";
import { hostnameOf } from "../lib/matching";
import { buildRule } from "../lib/rules";
import type { Settings } from "../lib/types";

interface Props {
  settings: Settings;
  update: (patch: Partial<Settings>) => Promise<void>;
  notify: (message: string, tone?: Tone) => void;
  onFindInHistory: (host: string) => void;
}

type State =
  | { status: "checking" }
  | { status: "no-access" }
  | { status: "ready"; devices: RemoteDevice[]; loadedAt: number }
  | { status: "error"; message: string };

async function readState(): Promise<State> {
  try {
    if (!(await hasDeviceAccess())) return { status: "no-access" };
    return { status: "ready", devices: await getDevices(), loadedAt: Date.now() };
  } catch (err) {
    return { status: "error", message: err instanceof Error ? err.message : String(err) };
  }
}

export function DevicesView({ settings, update, notify, onFindInHistory }: Props) {
  const [state, setState] = useState<State>({ status: "checking" });
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  const load = useCallback(() => readState().then(setState), []);

  useEffect(() => {
    let alive = true;
    readState().then((next) => alive && setState(next));
    return () => {
      alive = false;
    };
  }, []);

  const ready = state.status === "ready";
  useEffect(() => {
    if (!ready) return;
    return onDevicesChanged(() => load());
  }, [ready, load]);

  const allow = async () => {
    if (await requestDeviceAccess()) load();
    else notify("Access wasn't granted", "warning");
  };

  const revoke = async () => {
    await revokeDeviceAccess();
    setState({ status: "no-access" });
    notify("Device access turned off");
  };

  const neverKeep = (tab: RemoteTab) => {
    const result = buildRule(settings.rules, hostnameOf(tab.url), "domain");
    if ("error" in result) {
      notify(result.error, "warning");
      return;
    }
    update({ rules: [result.rule, ...settings.rules] });
    notify(`Added ${result.rule.pattern} to auto-clean`);
  };

  const toggleDevice = (name: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  if (state.status === "checking") return null;

  if (state.status === "no-access") {
    return (
      <div className="flex h-full flex-col px-6 pt-10 text-center">
        <Icon name="monitor" className="mx-auto size-6 text-faint" />
        <p className="mt-3 text-[13px] font-medium">See what's open on your other devices</p>
        <p className="mx-auto mt-1.5 max-w-72 text-xs leading-relaxed text-muted">
          View tabs open on your phone and other computers signed in to Chrome, then find those sites in your
          history or add them to auto-clean.
        </p>
        <button type="button" onClick={allow} className="btn btn-primary mx-auto mt-5">
          Allow access
        </button>
        <p className="mx-auto mt-auto mb-4 max-w-72 text-[11px] leading-relaxed text-faint">
          Chrome will ask you to confirm. This uses tab data Chrome already syncs to your account. Nothing leaves your
          browser, and you can turn it off at any time.
        </p>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="px-8 py-12 text-center">
        <p className="text-[13px] font-medium">Couldn't load your devices</p>
        <p className="mt-1 text-xs text-muted">{state.message}</p>
      </div>
    );
  }

  const { devices, loadedAt } = state;

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {devices.length === 0 ? (
          <div className="px-8 py-12 text-center">
            <p className="text-[13px] font-medium">No other devices found</p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Sign in to Chrome on your phone or another computer, and make sure sync is on for open tabs. Devices
              appear here a few minutes after they sync.
            </p>
          </div>
        ) : (
          devices.map((device) => {
            const isCollapsed = collapsed.has(device.name);
            return (
              <section key={device.name} className="border-b border-line">
                <button
                  type="button"
                  onClick={() => toggleDevice(device.name)}
                  aria-expanded={!isCollapsed}
                  className="focus-ring flex w-full items-center gap-2 px-4 pt-3 pb-2 text-left"
                >
                  <Icon
                    name="chevron"
                    className={cx("size-3.5 text-faint transition-transform", isCollapsed && "-rotate-90")}
                  />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{device.name}</span>
                  <span className="text-[11px] text-faint" title={device.lastSynced ? fullDate(device.lastSynced) : ""}>
                    {plural(device.tabs.length, "tab")}
                    {device.lastSynced > 0 && ` · synced ${timeAgo(device.lastSynced, loadedAt)}`}
                  </span>
                </button>
                {!isCollapsed && (
                  <ul className="pb-2">
                    {device.tabs.length === 0 && <li className="px-4 py-2 text-xs text-faint">No open tabs</li>}
                    {device.tabs.map((tab) => (
                      <TabRow
                        key={tab.key}
                        tab={tab}
                        onFind={() => onFindInHistory(hostnameOf(tab.url))}
                        onNeverKeep={() => neverKeep(tab)}
                      />
                    ))}
                  </ul>
                )}
              </section>
            );
          })
        )}
      </div>
      <div className="flex items-center gap-3 border-t border-line px-4 py-2 text-[11px] text-faint">
        <span className="flex-1">Tabs as of the last sync from each device.</span>
        <button type="button" onClick={load} className="focus-ring rounded hover:text-ink">
          Refresh
        </button>
        <button type="button" onClick={revoke} className="focus-ring rounded hover:text-ink">
          Turn off
        </button>
      </div>
    </div>
  );
}

function TabRow({ tab, onFind, onNeverKeep }: { tab: RemoteTab; onFind: () => void; onNeverKeep: () => void }) {
  return (
    <li className="group flex items-center gap-3 px-4 py-1.5 hover:bg-sunken">
      <Favicon url={tab.url} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] leading-snug" title={tab.title}>
          {tab.title}
        </p>
        <p className="truncate text-[11.5px] leading-snug text-faint" title={tab.url}>
          {displayUrl(tab.url)}
        </p>
      </div>
      <div className="flex shrink-0 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
        <button type="button" onClick={onFind} className="icon-btn" title="Find this site in history" aria-label="Find this site in history">
          <Icon name="search" className="size-3.5" />
        </button>
        <button type="button" onClick={onNeverKeep} className="icon-btn" title="Never keep this site in history" aria-label="Never keep this site in history">
          <Icon name="zap" className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => chrome.tabs.create({ url: tab.url })}
          className="icon-btn"
          title="Open here"
          aria-label="Open here"
        >
          <Icon name="external" className="size-3.5" />
        </button>
      </div>
    </li>
  );
}

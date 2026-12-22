import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "../components/Icon";
import { ActionBar, EmptyState, Highlight, Pills, SearchField, SelectAllBar, Switch, type Tone } from "../components/ui";
import { cx } from "../lib/cx";
import { plural } from "../lib/format";
import { parseTerms } from "../lib/matching";
import { useSelection } from "../lib/selection";

type Ext = chrome.management.ExtensionInfo;
type Filter = "all" | "enabled" | "disabled" | "dev";

function onExtensionsChanged(listener: () => void): () => void {
  const events = [
    chrome.management.onInstalled,
    chrome.management.onUninstalled,
    chrome.management.onEnabled,
    chrome.management.onDisabled,
  ] as { addListener(fn: () => void): void; removeListener(fn: () => void): void }[];
  events.forEach((e) => e.addListener(listener));
  return () => events.forEach((e) => e.removeListener(listener));
}

async function loadExtensions(): Promise<Ext[]> {
  const all = await chrome.management.getAll();
  return all
    .filter((e) => e.id !== chrome.runtime.id)
    .sort((a, b) => Number(b.enabled) - Number(a.enabled) || a.name.localeCompare(b.name));
}

function iconOf(ext: Ext): string | undefined {
  const icons = ext.icons ?? [];
  return (icons.find((i) => i.size >= 32) ?? icons.at(-1))?.url;
}

const TYPE_LABEL: Record<string, string> = {
  extension: "Extension",
  theme: "Theme",
  hosted_app: "App",
  packaged_app: "App",
  legacy_packaged_app: "App",
  login_screen_extension: "Extension",
};

export function ExtensionsView({ notify }: { notify: (message: string, tone?: Tone) => void }) {
  const [items, setItems] = useState<Ext[] | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const { selected, toggle, toggleAll, clear } = useSelection<string>();

  const reload = useCallback(() => loadExtensions().then(setItems), []);

  useEffect(() => {
    let alive = true;
    const refresh = () => loadExtensions().then((list) => alive && setItems(list));
    refresh();
    const off = onExtensionsChanged(refresh);
    return () => {
      alive = false;
      off();
    };
  }, []);

  const terms = useMemo(() => parseTerms(query), [query]);
  const list = useMemo(
    () =>
      (items ?? []).filter((e) => {
        if (filter === "enabled" && !e.enabled) return false;
        if (filter === "disabled" && e.enabled) return false;
        if (filter === "dev" && e.installType !== "development") return false;
        return !terms.length || terms.some((t) => `${e.name} ${e.description}`.toLowerCase().includes(t));
      }),
    [items, filter, terms],
  );
  const chosen = useMemo(() => list.filter((e) => selected.has(e.id)), [list, selected]);

  const setEnabled = async (exts: Ext[], enabled: boolean) => {
    let changed = 0;
    for (const e of exts) {
      if (!e.mayDisable || e.enabled === enabled) continue;
      try {
        await chrome.management.setEnabled(e.id, enabled);
        changed++;
      } catch {
        /* blocked by policy */
      }
    }
    clear();
    reload();
    notify(`${enabled ? "Turned on" : "Turned off"} ${plural(changed, "extension")}`);
  };

  const uninstall = async (e: Ext) => {
    try {
      await chrome.management.uninstall(e.id, { showConfirmDialog: true });
      notify(`Removed ${e.name}`);
    } catch {
      /* the user cancelled Chrome's confirmation */
    }
    reload();
  };

  if (!items) return null;

  const counts = {
    enabled: items.filter((e) => e.enabled).length,
    dev: items.filter((e) => e.installType === "development").length,
  };

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 px-4 pt-3 pb-3">
        <SearchField value={query} onChange={setQuery} placeholder="Search extensions" />
        <div className="flex flex-wrap items-center gap-2">
          <Pills
            value={filter}
            onChange={(f) => {
              setFilter(f);
              clear();
            }}
            options={[
              { value: "all", label: "All", count: items.length },
              { value: "enabled", label: "On", count: counts.enabled },
              { value: "disabled", label: "Off", count: items.length - counts.enabled },
              ...(counts.dev ? [{ value: "dev" as const, label: "Unpacked", count: counts.dev }] : []),
            ]}
          />
          <button
            type="button"
            onClick={() => chrome.tabs.create({ url: "chrome://extensions/" })}
            className="btn btn-secondary ml-auto h-7 text-xs"
          >
            Chrome's extensions page
          </button>
        </div>
      </div>

      {list.length > 0 && (
        <SelectAllBar
          total={list.length}
          selected={chosen.length}
          onToggleAll={() => toggleAll(list.map((e) => e.id))}
          label={plural(list.length, "item")}
        />
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {list.length === 0 ? (
          <EmptyState title="No extensions here" />
        ) : (
          <ul>
            {list.map((e) => {
              const icon = iconOf(e);
              const isOpen = open === e.id;
              return (
                <li key={e.id} className="border-b border-line/60 last:border-0">
                  <div className="group flex items-center gap-3 px-4 py-2 hover:bg-sunken">
                    <input
                      type="checkbox"
                      className="checkbox"
                      checked={selected.has(e.id)}
                      onChange={() => toggle(e.id)}
                      aria-label={`Select ${e.name}`}
                    />
                    {icon ? (
                      <img src={icon} alt="" className={cx("size-6 shrink-0", !e.enabled && "grayscale opacity-60")} />
                    ) : (
                      <Icon name="puzzle" className="size-6 shrink-0 text-faint" />
                    )}
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : e.id)}
                      aria-expanded={isOpen}
                      className={cx("focus-ring min-w-0 flex-1 rounded text-left", !e.enabled && "text-muted")}
                    >
                      <span className="block truncate text-[13px]">
                        <Highlight text={e.name} terms={terms} />
                        <span className="ml-1.5 text-[11px] text-faint">{e.version}</span>
                      </span>
                      <span className="block truncate text-[11.5px] text-faint">{e.description || TYPE_LABEL[e.type]}</span>
                    </button>
                    <span className="flex shrink-0 opacity-0 group-hover:opacity-100">
                      {e.optionsUrl && e.enabled && (
                        <button type="button" className="icon-btn" title="Options" aria-label="Options" onClick={() => chrome.tabs.create({ url: e.optionsUrl })}>
                          <Icon name="external" className="size-3.5" />
                        </button>
                      )}
                      {e.mayDisable && (
                        <button
                          type="button"
                          className="icon-btn hover:text-danger"
                          title="Uninstall"
                          aria-label={`Uninstall ${e.name}`}
                          onClick={() => uninstall(e)}
                        >
                          <Icon name="trash" className="size-3.5" />
                        </button>
                      )}
                    </span>
                    <Switch
                      size="sm"
                      label={`${e.enabled ? "Turn off" : "Turn on"} ${e.name}`}
                      checked={e.enabled}
                      onChange={(on) => setEnabled([e], on)}
                    />
                  </div>
                  {isOpen && (
                    <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-1 bg-canvas px-4 pt-1 pb-3 pl-[4.25rem] text-[11.5px]">
                      <dt className="text-faint">Type</dt>
                      <dd>{TYPE_LABEL[e.type] ?? e.type}</dd>
                      <dt className="text-faint">Installed from</dt>
                      <dd>{{ normal: "Chrome Web Store", development: "Unpacked (developer)", sideload: "Another program", admin: "Your administrator", other: "Other" }[e.installType]}</dd>
                      <dt className="text-faint">Permissions</dt>
                      <dd className="break-words">{e.permissions.length ? e.permissions.join(", ") : "None"}</dd>
                      <dt className="text-faint">Site access</dt>
                      <dd className="break-words">{e.hostPermissions.length ? e.hostPermissions.join(", ") : "None"}</dd>
                      {e.disabledReason && (
                        <>
                          <dt className="text-faint">Disabled because</dt>
                          <dd>{e.disabledReason === "permissions_increase" ? "It asked for new permissions" : "Unknown"}</dd>
                        </>
                      )}
                      <dt className="text-faint">ID</dt>
                      <dd className="font-mono text-[11px] text-muted">{e.id}</dd>
                      <dd className="col-span-2 mt-1">
                        <button
                          type="button"
                          onClick={() => chrome.tabs.create({ url: `chrome://extensions/?id=${e.id}` })}
                          className="text-ink underline underline-offset-2"
                        >
                          Open details in Chrome
                        </button>
                      </dd>
                    </dl>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {chosen.length > 0 && (
        <ActionBar selected={chosen.length} total={list.length}>
          <button type="button" onClick={() => setEnabled(chosen, true)} className="btn btn-secondary">
            Turn on
          </button>
          <button type="button" onClick={() => setEnabled(chosen, false)} className="btn btn-secondary">
            <Icon name="power" className="size-3.5" />
            Turn off
          </button>
        </ActionBar>
      )}
    </div>
  );
}

import { useCallback, useState, type ReactNode } from "react";
import { Icon, Logo } from "./components/Icon";
import { ThemeToggle } from "./components/ThemeToggle";
import { Toast } from "./components/ui";
import { cx } from "./lib/cx";
import { useSettings, useTheme, useToast } from "./lib/hooks";
import type { SavedSearch } from "./lib/types";
import { AutoCleanView } from "./views/AutoCleanView";
import { CleanView } from "./views/CleanView";
import { DevicesView } from "./views/DevicesView";

type Tab = "clean" | "auto" | "devices";

export default function App() {
  const [settings, update] = useSettings();
  const [tab, setTab] = useState<Tab>("clean");
  const [toast, notify] = useToast();
  // Changing the key remounts the search tab with a pre-filled query.
  const [search, setSearch] = useState<{ key: number; value?: SavedSearch }>({ key: 0 });
  useTheme(settings?.theme);

  const findInHistory = useCallback((host: string) => {
    setSearch((prev) => ({ key: prev.key + 1, value: { query: host, mode: "domain" } }));
    setTab("clean");
  }, []);

  const activeRules = settings?.autoCleanEnabled ? settings.rules.filter((r) => r.enabled).length : 0;

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-line px-4">
        <div className="flex items-center gap-2 pt-3 pb-1.5">
          <Logo className="size-5 shrink-0" />
          <h1 className="flex-1 text-sm font-semibold">History Cleaner</h1>
          <button
            type="button"
            onClick={() => {
              chrome.runtime.openOptionsPage();
              window.close();
            }}
            aria-label="Open the full manager"
            title="Open the full manager (Alt+Shift+M)"
            className="icon-btn"
          >
            <Icon name="layout" className="size-4" />
          </button>
          <ThemeToggle theme={settings?.theme} onChange={(theme) => update({ theme })} className="icon-btn -mr-1.5" />
        </div>
        <nav className="flex gap-5" role="tablist" aria-label="Sections">
          <TabButton active={tab === "clean"} onClick={() => setTab("clean")} id="clean">
            Find & delete
          </TabButton>
          <TabButton active={tab === "auto"} onClick={() => setTab("auto")} id="auto">
            Auto-clean
            {activeRules > 0 && (
              <span className="rounded bg-accent-soft px-1 text-[10px] leading-4 font-semibold text-accent tabular-nums">
                {activeRules}
              </span>
            )}
          </TabButton>
          <TabButton active={tab === "devices"} onClick={() => setTab("devices")} id="devices">
            Devices
          </TabButton>
        </nav>
      </header>

      <main className="relative min-h-0 flex-1">
        {settings && (
          <>
            <div role="tabpanel" id="panel-clean" aria-labelledby="tab-clean" hidden={tab !== "clean"} className="h-full">
              <CleanView
                key={search.key}
                initialSearch={search.value}
                settings={settings}
                update={update}
                notify={notify}
              />
            </div>
            {tab === "auto" && (
              <div role="tabpanel" id="panel-auto" aria-labelledby="tab-auto" className="h-full">
                <AutoCleanView settings={settings} update={update} notify={notify} />
              </div>
            )}
            {tab === "devices" && (
              <div role="tabpanel" id="panel-devices" aria-labelledby="tab-devices" className="h-full">
                <DevicesView settings={settings} update={update} notify={notify} onFindInHistory={findInHistory} />
              </div>
            )}
          </>
        )}
      </main>

      <Toast toast={toast} />
    </div>
  );
}

function TabButton({
  active,
  onClick,
  id,
  children,
}: {
  active: boolean;
  onClick: () => void;
  id: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      id={`tab-${id}`}
      aria-selected={active}
      aria-controls={`panel-${id}`}
      onClick={onClick}
      className={cx(
        "focus-ring -mb-px flex items-center gap-1.5 border-b-2 py-2 text-[13px] transition-colors",
        active ? "border-ink font-medium text-ink" : "border-transparent text-muted hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

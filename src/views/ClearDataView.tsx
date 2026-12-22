import { useEffect, useMemo, useState } from "react";
import { Icon } from "../components/Icon";
import { ConfirmDialog, Select, type Tone } from "../components/ui";
import { cx } from "../lib/cx";
import { RANGES, getActiveTabHost } from "../lib/history";
import { normalizeDomain } from "../lib/matching";
import type { TimeRange } from "../lib/types";

type DataKey = keyof chrome.browsingData.DataTypeSet;

interface Kind {
  key: DataKey;
  label: string;
  hint: string;
  /** Can be limited to specific sites. */
  perSite?: boolean;
  danger?: boolean;
}

const KINDS: Kind[] = [
  { key: "cache", label: "Cached images and files", hint: "Frees space. Sites may load a little slower the first time.", perSite: true },
  { key: "cookies", label: "Cookies", hint: "Signs you out of most sites.", perSite: true },
  { key: "localStorage", label: "Site storage", hint: "Saved preferences and offline data sites keep.", perSite: true },
  { key: "indexedDB", label: "Site databases", hint: "Larger offline data used by web apps.", perSite: true },
  { key: "cacheStorage", label: "Offline caches", hint: "Files web apps store to work offline.", perSite: true },
  { key: "serviceWorkers", label: "Service workers", hint: "Background scripts sites install.", perSite: true },
  { key: "fileSystems", label: "File systems", hint: "Sandboxed files created by sites.", perSite: true },
  { key: "history", label: "Browsing history", hint: "Every page you visited in this time range." },
  { key: "downloads", label: "Download list", hint: "Only the list. Files stay on disk." },
  { key: "formData", label: "Autofill form data", hint: "Saved addresses and things you typed into forms." },
  { key: "passwords", label: "Saved passwords", hint: "Permanently removes saved passwords.", danger: true },
];

const PRESETS: { label: string; keys: DataKey[] }[] = [
  { label: "Free up space", keys: ["cache", "cacheStorage"] },
  { label: "Sign out everywhere", keys: ["cookies"] },
  { label: "Privacy clean", keys: ["cache", "cookies", "history", "downloads", "formData"] },
  { label: "Full site data", keys: ["cache", "cookies", "localStorage", "indexedDB", "cacheStorage", "serviceWorkers", "fileSystems"] },
];

const RANGE_MS = Object.fromEntries(RANGES.map((r) => [r.value, r.ms])) as Record<TimeRange, number | null>;

function sinceFor(range: TimeRange): number {
  const ms = RANGE_MS[range];
  return ms ? Date.now() - ms : 0;
}

export function ClearDataView({ notify }: { notify: (message: string, tone?: Tone) => void }) {
  const [range, setRange] = useState<TimeRange>("hour");
  const [chosen, setChosen] = useState<Set<DataKey>>(() => new Set(["cache"]));
  const [scope, setScope] = useState<"all" | "sites">("all");
  const [sites, setSites] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getActiveTabHost().then((host) => host && setSites((s) => s || host));
  }, []);

  const origins = useMemo(
    () =>
      sites
        .split(/[\s,]+/)
        .map(normalizeDomain)
        .filter(Boolean)
        .flatMap((d) => [`https://${d}`, `http://${d}`, `https://www.${d}`, `http://www.${d}`]),
    [sites],
  );

  const available = scope === "sites" ? KINDS.filter((k) => k.perSite) : KINDS;
  const selected = available.filter((k) => chosen.has(k.key));

  const toggle = (key: DataKey) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const clear = async () => {
    setBusy(true);
    try {
      const options: chrome.browsingData.RemovalOptions = {
        since: sinceFor(range),
        ...(scope === "sites" ? { origins: origins as [string, ...string[]] } : {}),
      };
      const types = Object.fromEntries(selected.map((k) => [k.key, true])) as chrome.browsingData.DataTypeSet;
      await chrome.browsingData.remove(options, types);
      notify(`Cleared ${selected.map((k) => k.label.toLowerCase()).join(", ")}`);
    } catch (err) {
      notify(`Couldn't clear data: ${err instanceof Error ? err.message : err}`, "error");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  const rangeLabel = RANGES.find((r) => r.value === range)!.label.toLowerCase();
  const canClear = selected.length > 0 && (scope === "all" || origins.length > 0);

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pt-3 pb-4">
        <div className="flex gap-2">
          <Select label="Time range" value={range} options={RANGES} onChange={setRange} />
          <Select
            label="Which sites"
            value={scope}
            options={[
              { value: "all", label: "All sites" },
              { value: "sites", label: "Only specific sites" },
            ]}
            onChange={setScope}
          />
        </div>

        {scope === "sites" && (
          <div>
            <input
              value={sites}
              onChange={(e) => setSites(e.target.value)}
              placeholder="example.com, another-site.org"
              aria-label="Sites to clear"
              spellCheck={false}
              className="field w-full"
            />
            <p className="mt-1.5 text-[11px] text-faint">
              Separate sites with commas. Chrome only supports site data here, not history or passwords.
            </p>
          </div>
        )}

        <section>
          <h3 className="mb-2 text-xs font-medium text-muted">Quick picks</h3>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setChosen(new Set(p.keys))}
                className="focus-ring h-7 rounded-md border border-line bg-surface px-2.5 text-xs text-muted hover:border-line-strong hover:text-ink"
              >
                {p.label}
              </button>
            ))}
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-xs font-medium text-muted">What to clear</h3>
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {available.map((k) => (
              <li key={k.key}>
                <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-sunken">
                  <input type="checkbox" className="checkbox mt-0.5" checked={chosen.has(k.key)} onChange={() => toggle(k.key)} />
                  <span className="min-w-0">
                    <span className={cx("block text-[13px]", k.danger && "text-danger")}>{k.label}</span>
                    <span className="block text-[11.5px] text-faint">{k.hint}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="flex items-center gap-3 border-t border-line bg-surface px-4 py-2.5">
        <p className="min-w-0 flex-1 text-xs text-muted">
          {selected.length ? `${selected.length} selected · ${rangeLabel}` : "Nothing selected"}
        </p>
        <button type="button" disabled={!canClear || busy} onClick={() => setConfirming(true)} className="btn btn-danger">
          <Icon name="eraser" className="size-3.5" />
          Clear data
        </button>
      </div>

      {confirming && (
        <ConfirmDialog
          title="Clear browsing data?"
          description={
            <>
              This clears <strong className="font-medium text-ink">{selected.map((k) => k.label.toLowerCase()).join(", ")}</strong> from the{" "}
              {rangeLabel}
              {scope === "sites" ? ` for ${sites}` : " for all sites"}. It can't be undone.
            </>
          }
          confirmLabel={busy ? "Clearing…" : "Clear"}
          progress={null}
          onConfirm={clear}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}

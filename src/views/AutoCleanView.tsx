import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "../components/Icon";
import { Favicon, Switch, type Tone } from "../components/ui";
import { cx } from "../lib/cx";
import { plural } from "../lib/format";
import { getActiveTabHost } from "../lib/history";
import { useStats } from "../lib/hooks";
import { buildRule } from "../lib/rules";
import type { AutoCleanRule, MessageResponse, RuleMode, Settings } from "../lib/types";

interface Props {
  settings: Settings;
  update: (patch: Partial<Settings>) => Promise<void>;
  notify: (message: string, tone?: Tone) => void;
}

export function AutoCleanView({ settings, update, notify }: Props) {
  const stats = useStats();
  const [pattern, setPattern] = useState("");
  const [mode, setMode] = useState<RuleMode>("domain");
  const [running, setRunning] = useState(false);
  const [currentHost, setCurrentHost] = useState<string | null>(null);
  const { rules, autoCleanEnabled } = settings;

  useEffect(() => {
    getActiveTabHost().then(setCurrentHost);
  }, []);

  const addRule = (raw: string, ruleMode: RuleMode) => {
    const result = buildRule(rules, raw, ruleMode);
    if ("error" in result) {
      notify(result.error, "warning");
      return;
    }
    update({ rules: [result.rule, ...rules] });
    setPattern("");
    notify(`Future visits to ${result.rule.pattern} won't be kept`);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    addRule(pattern, mode);
  };

  const patchRule = (id: string, patch: Partial<AutoCleanRule>) =>
    update({ rules: rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  const removeRule = (id: string) => update({ rules: rules.filter((r) => r.id !== id) });

  const runNow = async () => {
    setRunning(true);
    try {
      const res: MessageResponse = await chrome.runtime.sendMessage({ type: "auto-clean:run" });
      if (!res?.ok) throw new Error(res?.error ?? "No response");
      notify(res.deleted ? `Removed ${plural(res.deleted, "page")} matching your rules` : "History is already clean");
    } catch (err) {
      notify(`Couldn't run auto-clean: ${err instanceof Error ? err.message : err}`, "error");
    } finally {
      setRunning(false);
    }
  };

  const enabledCount = rules.filter((r) => r.enabled).length;
  const canAddCurrent =
    currentHost && !rules.some((r) => r.mode === "domain" && r.pattern === currentHost);

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="space-y-5 px-4 pt-3 pb-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium">Remove pages as you visit them</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Anything matching a rule below is deleted from history right after you open it.
            </p>
          </div>
          <Switch
            label="Enable auto-clean"
            checked={autoCleanEnabled}
            onChange={(v) => update({ autoCleanEnabled: v })}
          />
        </div>

        <form onSubmit={onSubmit} className="space-y-2">
          <div className="flex gap-4 text-xs" role="radiogroup" aria-label="Rule type">
            {(
              [
                ["domain", "Website"],
                ["url", "URL contains"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex cursor-pointer items-center gap-1.5 text-muted has-checked:text-ink">
                <input
                  type="radio"
                  name="rule-mode"
                  checked={mode === value}
                  onChange={() => setMode(value)}
                  className="size-3.5 accent-(--accent)"
                />
                {label}
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder={mode === "domain" ? "facebook.com" : "/watch?v="}
              aria-label={mode === "domain" ? "Website to auto-clean" : "Text the URL contains"}
              spellCheck={false}
              className="field min-w-0 flex-1"
            />
            <button type="submit" disabled={!pattern.trim()} className="btn btn-primary">
              Add rule
            </button>
          </div>
          <p className="text-[11px] text-faint">
            {mode === "domain"
              ? "Subdomains are included, so google.com also covers mail.google.com."
              : "Matches any page whose address contains this text."}
          </p>
        </form>

        <section>
          <h3 className="mb-2 flex items-baseline justify-between text-xs font-medium text-muted">
            Rules
            {rules.length > 0 && <span className="font-normal text-faint">{enabledCount} active</span>}
          </h3>

          {canAddCurrent && (
            <button
              type="button"
              onClick={() => addRule(currentHost, "domain")}
              className="focus-ring mb-2 flex w-full items-center gap-2.5 rounded-lg border border-dashed border-line-strong px-3 py-2 text-left text-xs text-muted transition-colors hover:bg-sunken hover:text-ink"
            >
              <Icon name="plus" className="size-3.5" />
              <span className="min-w-0 flex-1 truncate">
                Add <span className="font-medium text-ink">{currentHost}</span>
              </span>
            </button>
          )}

          {rules.length === 0 ? (
            !canAddCurrent && (
              <p className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-xs text-muted">
                No rules yet. Add a website above.
              </p>
            )
          ) : (
            <ul
              className={cx(
                "divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface",
                !autoCleanEnabled && "opacity-50",
              )}
            >
              {rules.map((rule) => (
                <li key={rule.id} className="group flex items-center gap-3 px-3 py-2">
                  {rule.mode === "domain" ? (
                    <Favicon url={`https://${rule.pattern}`} />
                  ) : (
                    <Icon name="link" className="size-4 shrink-0 text-faint" />
                  )}
                  <div className={cx("min-w-0 flex-1", !rule.enabled && "opacity-50")}>
                    <p className="truncate text-[13px]">{rule.pattern}</p>
                    <p className="text-[11px] text-faint">{rule.mode === "domain" ? "Website" : "URL contains"}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeRule(rule.id)}
                    aria-label={`Delete rule ${rule.pattern}`}
                    title="Delete rule"
                    className="icon-btn opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-danger"
                  >
                    <Icon name="trash" className="size-3.5" />
                  </button>
                  <Switch
                    size="sm"
                    label={`${rule.enabled ? "Disable" : "Enable"} rule ${rule.pattern}`}
                    checked={rule.enabled}
                    onChange={(enabled) => patchRule(rule.id, { enabled })}
                  />
                </li>
              ))}
            </ul>
          )}

          {rules.length > 0 && (
            <button
              type="button"
              onClick={runNow}
              disabled={running || !autoCleanEnabled || enabledCount === 0}
              className="btn btn-secondary mt-3 w-full"
            >
              <Icon name="refresh" className={cx("size-3.5", running && "animate-spin")} />
              {running ? "Cleaning…" : "Apply rules to existing history"}
            </button>
          )}
        </section>
      </div>

      <p className="mt-auto border-t border-line px-4 py-2.5 text-[11px] text-faint tabular-nums">
        {plural(stats?.autoCleaned ?? 0, "page")} auto-cleaned · {(stats?.deleted ?? 0).toLocaleString()} deleted
        manually
      </p>
    </div>
  );
}

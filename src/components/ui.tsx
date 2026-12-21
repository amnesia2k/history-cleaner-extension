import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "../lib/cx";
import { faviconUrl } from "../lib/history";
import { Icon } from "./Icon";

export function Switch({
  checked,
  onChange,
  label,
  size = "md",
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  size?: "sm" | "md";
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      onClick={() => onChange(!checked)}
      className={cx(
        "focus-ring relative inline-flex shrink-0 items-center rounded-full transition-colors",
        size === "sm" ? "h-4.5 w-8" : "h-5 w-9",
        checked ? "bg-accent" : "bg-line-strong",
      )}
    >
      <span
        className={cx(
          "inline-block rounded-full bg-white shadow-sm transition-transform",
          size === "sm" ? "size-3.5" : "size-4",
          checked ? (size === "sm" ? "translate-x-4" : "translate-x-4.5") : "translate-x-0.5",
        )}
      />
    </button>
  );
}

export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <label className="relative flex min-w-0 flex-1 items-center">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="focus-ring h-8 w-full min-w-0 cursor-pointer appearance-none truncate rounded-md border border-line bg-surface pr-7 pl-2.5 text-xs text-muted transition-colors hover:border-line-strong hover:text-ink"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="chevron" className="pointer-events-none absolute right-2 size-3.5 text-faint" />
    </label>
  );
}

export function Chip({
  children,
  onClick,
  onRemove,
  title,
  icon,
}: {
  children: ReactNode;
  onClick: () => void;
  onRemove?: () => void;
  title?: string;
  icon?: ReactNode;
}) {
  return (
    <span className="inline-flex max-w-full items-center rounded-md border border-line bg-surface text-xs text-ink transition-colors hover:border-line-strong hover:bg-sunken">
      <button
        type="button"
        onClick={onClick}
        title={title}
        className={cx("focus-ring inline-flex min-w-0 items-center gap-1.5 rounded-md py-1 pl-2", onRemove ? "pr-1" : "pr-2")}
      >
        {icon}
        <span className="truncate">{children}</span>
      </button>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove"
          className="focus-ring mr-1 rounded p-0.5 text-faint hover:text-ink"
        >
          <Icon name="x" className="size-3" />
        </button>
      )}
    </span>
  );
}

export function Favicon({ url, className = "size-4" }: { url: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <Icon name="globe" className={cx(className, "shrink-0 text-faint")} />;
  return (
    <img
      src={faviconUrl(url)}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className={cx(className, "shrink-0 rounded-sm")}
    />
  );
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Wraps occurrences of any term in a <mark>. */
export function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length || !text) return <>{text}</>;
  const pattern = new RegExp(`(${terms.map(escapeRegExp).join("|")})`, "gi");
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="rounded-[2px] bg-mark text-inherit">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  progress,
  onConfirm,
  onCancel,
}: {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  progress: { done: number; total: number } | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const busy = progress !== null;

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return (
    <div className="animate-fade-in fixed inset-0 z-40 flex items-end bg-black/30 p-3 dark:bg-black/55">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-desc"
        className="animate-slide-up w-full rounded-xl border border-line bg-surface p-4 shadow-lg"
      >
        <h2 id="confirm-title" className="text-sm font-semibold">
          {title}
        </h2>
        <div id="confirm-desc" className="mt-1.5 text-xs leading-relaxed text-muted">
          {description}
        </div>

        {busy ? (
          <div className="mt-4" role="status" aria-live="polite">
            <div className="h-1 overflow-hidden rounded-full bg-sunken">
              <div
                className="h-full bg-danger transition-[width] duration-150"
                style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-muted tabular-nums">
              Deleting {progress.done.toLocaleString()} of {progress.total.toLocaleString()}…
            </p>
          </div>
        ) : (
          <div className="mt-4 flex justify-end gap-2">
            <button ref={cancelRef} type="button" onClick={onCancel} className="btn btn-secondary">
              Cancel
            </button>
            <button type="button" onClick={onConfirm} className="btn btn-danger">
              {confirmLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export type Tone = "success" | "warning" | "error";
export interface ToastState {
  id: number;
  message: string;
  tone: Tone;
}

export function Toast({ toast }: { toast: ToastState | null }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-16 z-50 flex justify-center px-4">
      {toast && (
        <div
          key={toast.id}
          className="animate-slide-up flex max-w-full items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-on-primary shadow-lg"
        >
          {toast.tone !== "success" && <Icon name="alert" className="size-3.5 shrink-0" />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}

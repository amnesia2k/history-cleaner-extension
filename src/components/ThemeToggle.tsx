import type { Theme } from "../lib/types";
import { Icon } from "./Icon";

const THEMES: { value: Theme; label: string; icon: "monitor" | "sun" | "moon" }[] = [
  { value: "system", label: "System theme", icon: "monitor" },
  { value: "light", label: "Light theme", icon: "sun" },
  { value: "dark", label: "Dark theme", icon: "moon" },
];

export function ThemeToggle({
  theme = "system",
  onChange,
  className,
  showLabel,
}: {
  theme?: Theme;
  onChange: (theme: Theme) => void;
  className?: string;
  showLabel?: boolean;
}) {
  const index = THEMES.findIndex((t) => t.value === theme);
  const current = THEMES[index];
  const next = THEMES[(index + 1) % THEMES.length];
  return (
    <button
      type="button"
      onClick={() => onChange(next.value)}
      aria-label={`${current.label}. Switch to ${next.label.toLowerCase()}`}
      title={current.label}
      className={className ?? "icon-btn"}
    >
      <Icon name={current.icon} className="size-4" />
      {showLabel && <span>{current.label}</span>}
    </button>
  );
}

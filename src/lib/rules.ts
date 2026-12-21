import { normalizeDomain } from "./matching";
import type { AutoCleanRule, RuleMode } from "./types";

/** Validates input and returns a new rule, or a message explaining why it can't be added. */
export function buildRule(
  existing: AutoCleanRule[],
  raw: string,
  mode: RuleMode,
): { rule: AutoCleanRule } | { error: string } {
  const pattern = mode === "domain" ? normalizeDomain(raw) : raw.trim().toLowerCase();
  if (!pattern) return { error: "Enter a website or some text" };
  if (existing.some((r) => r.pattern === pattern && r.mode === mode)) {
    return { error: "That rule already exists" };
  }
  return { rule: { id: crypto.randomUUID(), pattern, mode, enabled: true, createdAt: Date.now() } };
}

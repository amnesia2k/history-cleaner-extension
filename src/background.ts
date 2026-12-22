import { connectLiveReload } from "./lib/live-reload";
import { prepare, ruleMatches } from "./lib/matching";
import { sweepWithRules } from "./lib/history";
import { getSettings, incrementStat } from "./lib/storage";
import type { AutoCleanRule, Message, MessageResponse, Settings } from "./lib/types";

if (import.meta.env.VITE_LIVE_RELOAD) connectLiveReload();

let cached: Promise<Settings> | null = null;
const settings = () => (cached ??= getSettings());

chrome.storage.onChanged.addListener((_changes, area) => {
  if (area === "sync") cached = null;
});

async function activeRules(): Promise<AutoCleanRule[]> {
  const s = await settings();
  return s.autoCleanEnabled ? s.rules.filter((r) => r.enabled) : [];
}

async function handleVisit(item: chrome.history.HistoryItem) {
  const url = item.url;
  if (!url) return;
  const rules = await activeRules();
  const key = prepare(item);
  if (!rules.some((rule) => ruleMatches(key, rule))) return;

  await chrome.history.deleteUrl({ url });
  await incrementStat("autoCleaned", 1);

  // Safety net: a redirect or late page update can write the entry again right after the visit.
  setTimeout(() => {
    chrome.history.deleteUrl({ url }).catch(() => {});
  }, 4000);
}

async function sweep(): Promise<number> {
  const deleted = await sweepWithRules(await activeRules());
  await incrementStat("autoCleaned", deleted);
  return deleted;
}

chrome.commands.onCommand.addListener((command) => {
  if (command === "open-manager") chrome.runtime.openOptionsPage();
});

chrome.history.onVisited.addListener((item) => {
  handleVisit(item).catch((err) => console.error("Auto-clean failed", err));
});

// Catch anything visited while the extension was disabled or the browser was syncing.
chrome.runtime.onStartup.addListener(() => {
  sweep().catch((err) => console.error("Startup sweep failed", err));
});

chrome.runtime.onMessage.addListener(
  (message: Message, sender, sendResponse: (r: MessageResponse) => void) => {
    if (sender.id !== chrome.runtime.id || message?.type !== "auto-clean:run") return;
    sweep()
      .then((deleted) => sendResponse({ ok: true, deleted }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true; // keep the channel open for the async response
  },
);

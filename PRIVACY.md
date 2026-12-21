# Privacy Policy — History Cleaner

_Last updated: December 21, 2026_

History Cleaner is a Chrome extension that helps you find and delete entries from your browsing history. It is built to be private by design.

## What the extension accesses

| Data | Why | Where it goes |
| --- | --- | --- |
| Your browsing history (page URLs, titles, visit times, visit counts) | To show pages that match your search and delete the ones you choose, and to remove pages that match your auto-clean rules | Read and processed **only inside your browser**. Never stored by the extension, never transmitted. |
| The address of the tab you're on, when you open the popup | To offer "Current site" shortcuts | Used only while the popup is open. Never stored or transmitted. |
| Tabs open on your other signed-in devices (titles and addresses), **only if you turn on the Devices tab** | To show what's open on your phone or other computers so you can find those sites in history or add them to auto-clean | Read from data Chrome already syncs to your Google account. Shown only while the popup is open. Never stored or transmitted by the extension. |
| Your settings (saved searches, auto-clean rules, theme) | So your preferences persist | Saved with `chrome.storage.sync`. If you're signed in to Chrome with sync turned on, Google syncs this between your own browsers. The developer never receives it. |
| Simple counters (number of pages deleted) | Shown in the Auto-clean tab | Saved locally with `chrome.storage.local`. |
| Website icons (favicons) | To display next to results | Loaded from Chrome's local favicon cache. |

## What the extension does not do

- It makes **no network requests**. No analytics, tracking, advertising, or remote code.
- It does **not** sell, share, or transfer any data to anyone.
- It does **not** use your data for any purpose other than the single purpose described above.
- It does **not** use or transfer data to determine creditworthiness or for lending purposes.

## Permissions

- **history**: search and delete browsing history entries.
- **storage**: save your settings and rules.
- **favicon**: show website icons from Chrome's local cache.
- **activeTab**: read the current tab's address only when you click the extension icon.
- **sessions** and **tabs** (optional): requested only if you open the Devices tab and click "Allow access". They let the extension list the tabs open on your other signed-in devices. You can revoke them at any time with "Turn off" in that tab.

## Deleting your data

Uninstalling the extension removes all of its stored settings. History you deleted with the extension cannot be recovered.

## Contact

Questions or concerns: open an issue at <https://github.com/amnesia2k/history-cleaner-extension/issues>.

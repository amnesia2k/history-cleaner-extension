# 🧹 History Cleaner

A fast, private Chrome extension to **find and delete browsing history by keyword or website**, plus **auto-clean rules** that keep chosen sites out of your history entirely.

![History Cleaner](store/promo-marquee-1400x560.png)

## ✨ Features

**Find & delete**
- Live search across titles and URLs as you type, with matches highlighted
- Match by **website** (includes subdomains), **URL**, **title**, or both
- Search several keywords at once: `reddit, twitter`
- Time filter: last hour / 24 hours / 7 days / 4 weeks / all time
- Review results with favicon, last visit and visit count, and untick anything you want to keep
- Confirmation dialog, progress bar for large deletions, and an accurate result count

**Auto-clean**
- Rules by website or "URL contains"; matching visits are removed as soon as they happen
- Toggle each rule, or pause auto-clean entirely
- "Clean existing history now" applies your rules to past history
- One click to add the site you're on

**Devices** *(optional)*
- See tabs open on your phone and other signed-in computers
- Find those sites in history or add them to auto-clean in one click

**Shortcuts**
- "Current site" quick search, most-visited sites, saved searches
- Keyboard shortcut **Alt+Shift+H** to open the popup

**Polish**
- Light / dark / system theme
- Keyboard accessible
- 100% local: no network requests, analytics or tracking. See [PRIVACY.md](PRIVACY.md).

## 🧪 Development

```bash
bun install
bun run dev        # popup in a normal browser tab, with mock history data
bun run build      # production build → dist/
bun run lint
```

**Load it into Chrome:** open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and select `dist/`.

## 📦 Publishing

```bash
bun run package    # build + zip → release/history-cleaner-v<version>.zip
bun run icons      # regenerate icons and store artwork from SVG
```

The full Chrome Web Store submission kit (description, permission justifications, assets checklist) is in [store/LISTING.md](store/LISTING.md).

The version comes from `package.json`. The manifest is generated from [manifest.config.ts](manifest.config.ts).

## 🗂 Project structure

```
src/
  App.tsx              popup shell: header, tabs, theme, toasts
  views/CleanView      search, filter, select and delete
  views/AutoCleanView  auto-clean rules and stats
  background.ts        service worker that applies auto-clean rules on each visit
  lib/                 matching, history, storage, hooks, dev mock
scripts/               icon rendering and release zipping
store/                 store artwork and listing copy
```

## 🔐 Permissions

| Permission | Used for |
| --- | --- |
| `history` | Search and delete history entries |
| `storage` | Save rules, saved searches and theme |
| `favicon` | Show site icons from Chrome's local cache |
| `activeTab` | "Current site" shortcuts, only when you open the popup |
| `sessions`, `tabs` *(optional)* | Devices tab: tabs open on your other signed-in devices. Requested only when you click "Allow access" |

## ⚠️ Note

Deleting a page removes **every visit** to that page. Chrome can't remove only some of a page's visits. Deleted history can't be recovered.

## 📄 License

[MIT](./LICENSE)

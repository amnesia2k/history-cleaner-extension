# 🧹 History Cleaner

A fast, private Chrome extension to **find and delete browsing history by keyword or website**, plus **auto-clean rules** that keep chosen sites out of your history entirely.

![History Cleaner](store/promo-marquee-1400x560.png)

## ✨ Features

The **popup** handles the quick jobs: find and delete history, auto-clean rules, and the tabs open on your other devices. The **manager** is a full page (popup's sidebar button, right-click the icon → Options, or **Alt+Shift+M**) that covers everything else:

| Section | What you can do |
| --- | --- |
| **Overview** | Counts for every section, with anything worth cleaning flagged |
| **History** | Live search by keyword or website, time filters, review and delete |
| **Auto-clean** | Sites and URL patterns removed from history as soon as you visit |
| **Recently closed** | Reopen closed tabs and whole windows |
| **Bookmarks** | Search, find duplicates, remove empty folders, bulk move/delete, sort a folder, export to HTML |
| **Tabs** | All windows and tabs, close duplicates, sleep background tabs, group by site, pin/mute/close, saved sessions |
| **Reading list** | Unread/read filters, add the current page, mark read, clear read items |
| **Downloads** | Filter large, old, deleted or failed downloads; open, show in folder, remove from list, delete files |
| **Clear data** | Cache, cookies, site storage, history, form data, passwords… by time range, for all or specific sites |
| **Cookies** | Cookies grouped by site, a "keep" list, and "delete all except kept" |
| **Extensions** | Turn extensions on/off in bulk, see their permissions, open options, uninstall |
| **Devices** | Tabs open on your phone and other signed-in computers |

Light/dark/system theme, keyboard accessible, and nothing ever leaves your browser.

## 🧪 Development

```bash
bun install
bun run dev        # popup in a normal browser tab, with mock history data
bun run watch      # rebuild on save and auto-reload the extension in Chrome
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
  ManagerApp.tsx       full-page manager: sidebar + sections
  views/               one file per section (CleanView = history)
  background.ts        service worker that applies auto-clean rules on each visit
  lib/                 matching, history, storage, hooks, dev mock
scripts/               icon rendering and release zipping
store/                 store artwork and listing copy
```

## 🔐 Permissions

This is a personal build, so every permission is granted at install: `history`, `bookmarks`, `tabs`, `tabGroups`, `sessions`, `readingList`, `downloads`, `downloads.open`, `browsingData`, `cookies`, `management`, `storage`, `favicon`, and access to all sites (needed to read and delete cookies). Chrome will show a long warning when you load it. That's expected.

## ⚠️ Note

Deleting a page removes **every visit** to that page. Chrome can't remove only some of a page's visits. Deleted history can't be recovered.

## 📄 License

[MIT](./LICENSE)

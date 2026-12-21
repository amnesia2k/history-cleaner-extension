# Chrome Web Store submission kit

Everything you need to fill in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole) form.

## 1. Package

```bash
bun install
bun run package        # → release/history-cleaner-v<version>.zip
```

Upload that zip. To ship an update later, bump `version` in `package.json`, then run `bun run package` again.

## 2. Store listing tab

**Name:** History Cleaner

**Summary** (from the manifest, 121/132 chars):
> Find and delete browsing history by keyword or website, and auto-clean sites you never want saved. Private: runs locally.

**Category:** Tools (or Privacy & Security)

**Language:** English

**Description:**

```
Clean up your browsing history without wiping all of it.

History Cleaner lets you search your Chrome history by keyword or website, review exactly what matches, and delete only what you want. Set up auto-clean rules and sites you never want in your history disappear the moment you visit them.

Find & delete
• Live search across page titles and URLs as you type
• Match by website (includes subdomains), URL, or title
• Search several keywords at once: "reddit, twitter, youtube"
• Filter by time: last hour, 24 hours, 7 days, 4 weeks, or all time
• Review every match with its icon, title, address, last visit and visit count
• Untick anything you want to keep, then delete the rest in one click
• Clear confirmation and a progress bar for large clean-ups

Auto-clean
• Add a website or URL pattern and it never stays in your history again
• Turn rules on and off individually, or pause auto-clean entirely
• "Clean existing history now" removes past visits that match your rules
• One-click "Never keep this site in history" for the site you're on

Your other devices
• Optional Devices tab shows tabs open on your phone and other computers signed in to Chrome
• Find any of those sites in your history, or add them to auto-clean, in one click
• Off until you allow it, and you can turn it off at any time

Shortcuts
• "Current site" button finds every visit to the page you're on
• Your most-visited sites, one click away
• Save searches you run often
• Keyboard shortcut: Alt+Shift+H

Design
• Quiet, fast interface with light and dark mode (follows your system)
• Fully keyboard accessible

Private by design
• Everything happens locally in your browser
• No accounts, analytics, tracking or network requests
• Open source

Note: Deleting a page removes every visit to that page from your history. Deleted history can't be recovered.
```

## 3. Graphic assets (in this folder)

| Asset | File | Required |
| --- | --- | --- |
| Store icon 128×128 | `store-icon-128.png` | Yes |
| Small promo tile 440×280 | `promo-small-440x280.png` | Yes |
| Marquee promo tile 1400×560 | `promo-marquee-1400x560.png` | Optional |
| Screenshots 1280×800 (1–5) | _take these yourself, see below_ | Yes, at least 1 |

**Screenshots:** load the extension, open the popup on a normal page, and capture it. Place each capture on a 1280×800 canvas (a soft gradient background works well). Suggested shots:
1. A search like `youtube` showing the results list
2. The delete confirmation dialog
3. The Auto-clean tab with a few rules
4. Dark mode

Regenerate the icon and promo art with `bun run icons`.

## 4. Privacy practices tab

**Single purpose:**
> History Cleaner lets users search their browsing history and delete matching entries, either on demand or automatically through rules the user creates.

**Permission justifications:**

- **history:** Core functionality. The extension searches the user's browsing history for pages that match their keyword or website and deletes the entries they select. It also deletes newly visited pages that match the user's own auto-clean rules.
- **storage:** Saves the user's preferences: auto-clean rules, saved searches, theme, and local counters of deleted pages.
- **favicon:** Shows each website's icon next to the matching history entries so users can recognise pages quickly. Icons come from Chrome's local favicon cache.
- **activeTab:** When the user clicks the toolbar icon, reads the current tab's address so the popup can offer "find visits to this site" and "never keep this site in history" shortcuts. No other tab data is accessed.

- **sessions (optional):** Only requested when the user opens the Devices tab and clicks "Allow access". Used to list the user's own synced devices and the tabs open on them, so they can find those sites in history or add auto-clean rules.
- **tabs (optional):** Requested together with sessions. Chrome only exposes the titles and addresses of synced tabs when this permission is granted. Never used to read or modify the user's open tabs on this computer.

**Remote code:** No, I am not using remote code.

**Data usage:** tick **Web history**, because the extension reads browsing history locally to perform its single purpose. Then certify all three statements: data is not sold to third parties, not used or transferred for purposes unrelated to the item's single purpose, and not used for creditworthiness or lending.

**Privacy policy URL:**
`https://github.com/amnesia2k/history-cleaner-extension/blob/master/PRIVACY.md`
(The repo must be public for this link to work. If it isn't, host `PRIVACY.md` somewhere public, such as GitHub Pages or a Gist.)

## 5. Distribution

Visibility: Public. Regions: All regions. Price: Free.

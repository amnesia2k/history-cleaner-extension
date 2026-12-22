import pkg from "./package.json" with { type: "json" };

/** Source of truth for dist/manifest.json. The version comes from package.json. */
export default {
  manifest_version: 3,
  name: "History Cleaner",
  short_name: "History Cleaner",
  version: pkg.version,
  description:
    "Manage and clean your browser: history, bookmarks, tabs, downloads, cookies, site data, extensions and more. Runs locally.",
  minimum_chrome_version: "120",
  // Personal build: every permission is granted at install.
  permissions: [
    "history",
    "storage",
    "favicon",
    "tabs",
    "tabGroups",
    "bookmarks",
    "downloads",
    "downloads.open",
    "browsingData",
    "cookies",
    "management",
    "readingList",
    "sessions",
  ],
  host_permissions: ["<all_urls>"],
  options_page: "manager.html",
  background: {
    service_worker: "background.js",
    type: "module",
  },
  action: {
    default_popup: "index.html",
    default_title: "History Cleaner",
    default_icon: {
      16: "icons/icon-16.png",
      32: "icons/icon-32.png",
      48: "icons/icon-48.png",
    },
  },
  icons: {
    16: "icons/icon-16.png",
    32: "icons/icon-32.png",
    48: "icons/icon-48.png",
    128: "icons/icon-128.png",
  },
  commands: {
    _execute_action: {
      suggested_key: { default: "Alt+Shift+H" },
      description: "Open History Cleaner",
    },
    "open-manager": {
      suggested_key: { default: "Alt+Shift+M" },
      description: "Open the full manager",
    },
  },
};

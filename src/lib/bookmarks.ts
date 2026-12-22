export interface BookmarkItem {
  id: string;
  parentId: string;
  title: string;
  url?: string;
  /** Folder path, e.g. "Bookmarks bar / Work". */
  path: string;
  dateAdded: number;
  isFolder: boolean;
  childCount: number;
  /** Bookmarks bar, Other bookmarks, Mobile bookmarks: can't be moved or deleted. */
  permanent: boolean;
}

export interface BookmarkData {
  bookmarks: BookmarkItem[];
  folders: BookmarkItem[];
  tree: chrome.bookmarks.BookmarkTreeNode;
}

export async function loadBookmarks(): Promise<BookmarkData> {
  const [tree] = await chrome.bookmarks.getTree();
  const bookmarks: BookmarkItem[] = [];
  const folders: BookmarkItem[] = [];

  const walk = (node: chrome.bookmarks.BookmarkTreeNode, path: string[]) => {
    for (const child of node.children ?? []) {
      const item: BookmarkItem = {
        id: child.id,
        parentId: child.parentId ?? "",
        title: child.title,
        url: child.url,
        path: path.join(" / "),
        dateAdded: child.dateAdded ?? 0,
        isFolder: !child.url,
        childCount: child.children?.length ?? 0,
        permanent: node.id === tree.id,
      };
      if (item.isFolder) {
        folders.push(item);
        walk(child, [...path, child.title]);
      } else {
        bookmarks.push(item);
      }
    }
  };
  walk(tree, []);
  return { bookmarks, folders, tree };
}

/** Treats http/https, "www." and a trailing slash as the same address. */
export function normalizeUrl(url: string): string {
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");
}

/** Groups of bookmarks pointing at the same page, oldest first in each group. */
export function findDuplicates(bookmarks: BookmarkItem[]): BookmarkItem[][] {
  const groups = new Map<string, BookmarkItem[]>();
  for (const b of bookmarks) {
    if (!b.url) continue;
    const key = normalizeUrl(b.url);
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  return [...groups.values()]
    .filter((g) => g.length > 1)
    .map((g) => g.sort((a, b) => a.dateAdded - b.dateAdded))
    .sort((a, b) => b.length - a.length);
}

export function emptyFolders(folders: BookmarkItem[]): BookmarkItem[] {
  return folders.filter((f) => !f.permanent && f.childCount === 0);
}

export function folderLabel(folder: BookmarkItem): string {
  return folder.path ? `${folder.path} / ${folder.title}` : folder.title;
}

export type SortOrder = "title" | "url" | "newest" | "oldest";

/** Reorders a folder's direct children: sub-folders first, then bookmarks. */
export async function sortFolder(folderId: string, order: SortOrder): Promise<number> {
  const children = await chrome.bookmarks.getChildren(folderId);
  const compare = (a: chrome.bookmarks.BookmarkTreeNode, b: chrome.bookmarks.BookmarkTreeNode) => {
    if (!a.url !== !b.url) return a.url ? 1 : -1;
    switch (order) {
      case "url":
        return (a.url ?? a.title).localeCompare(b.url ?? b.title);
      case "newest":
        return (b.dateAdded ?? 0) - (a.dateAdded ?? 0);
      case "oldest":
        return (a.dateAdded ?? 0) - (b.dateAdded ?? 0);
      default:
        return a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true });
    }
  };
  const sorted = [...children].sort(compare);
  for (const [index, node] of sorted.entries()) {
    await chrome.bookmarks.move(node.id, { parentId: folderId, index });
  }
  return sorted.length;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

/** Netscape bookmark file: the format every browser can import. */
export function toBookmarkHtml(tree: chrome.bookmarks.BookmarkTreeNode): string {
  const lines: string[] = [
    "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    "<TITLE>Bookmarks</TITLE>",
    "<H1>Bookmarks</H1>",
    "<DL><p>",
  ];
  const walk = (nodes: chrome.bookmarks.BookmarkTreeNode[], depth: number) => {
    const pad = "    ".repeat(depth);
    for (const node of nodes) {
      const added = Math.floor((node.dateAdded ?? 0) / 1000);
      if (node.url) {
        lines.push(`${pad}<DT><A HREF="${escapeHtml(node.url)}" ADD_DATE="${added}">${escapeHtml(node.title)}</A>`);
      } else {
        lines.push(`${pad}<DT><H3 ADD_DATE="${added}">${escapeHtml(node.title)}</H3>`);
        lines.push(`${pad}<DL><p>`);
        walk(node.children ?? [], depth + 1);
        lines.push(`${pad}</DL><p>`);
      }
    }
  };
  walk(tree.children ?? [], 1);
  lines.push("</DL><p>");
  return lines.join("\n");
}

/** Saves text as a file via a temporary link (no downloads permission needed). */
export function saveTextFile(name: string, text: string, type = "text/html") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Debounced subscription to every bookmark change event. */
export function onBookmarksChanged(listener: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const fire = () => {
    clearTimeout(timer);
    timer = setTimeout(listener, 150);
  };
  const events = [
    chrome.bookmarks.onCreated,
    chrome.bookmarks.onRemoved,
    chrome.bookmarks.onChanged,
    chrome.bookmarks.onMoved,
    chrome.bookmarks.onChildrenReordered,
  ] as { addListener(fn: () => void): void; removeListener(fn: () => void): void }[];
  events.forEach((e) => e.addListener(fire));
  return () => {
    clearTimeout(timer);
    events.forEach((e) => e.removeListener(fire));
  };
}

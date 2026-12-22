/**
 * Rebuilds dist/ on every change and tells the loaded extension to reload itself.
 * Usage: `bun run watch`, then load dist/ in chrome://extensions once (or reload it once).
 * Leave it running; stop with Ctrl+C.
 */
import { build } from "vite";
import type { ServerWebSocket } from "bun";

const PORT = 35730; // keep in sync with src/lib/live-reload.ts
process.env.VITE_LIVE_RELOAD = "1";

const clients = new Set<ServerWebSocket<unknown>>();

Bun.serve({
  port: PORT,
  hostname: "localhost",
  fetch(req, server) {
    if (server.upgrade(req)) return;
    return new Response("History Cleaner live reload is running.");
  },
  websocket: {
    open: (ws) => {
      clients.add(ws);
      console.log("Extension connected");
    },
    close: (ws) => clients.delete(ws),
    message() {},
  },
});

// Regular traffic keeps Chrome from shutting the extension's service worker down.
setInterval(() => clients.forEach((ws) => ws.send("ping")), 20_000);

let timer: ReturnType<typeof setTimeout> | undefined;
const reload = () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const n = clients.size;
    clients.forEach((ws) => ws.send("reload"));
    console.log(`[${new Date().toLocaleTimeString()}] Built.${n ? " Extension reloaded." : " Waiting for the extension to connect…"}`);
  }, 300);
};

const watcher = await build({ build: { watch: {} } });
if ("on" in watcher) {
  watcher.on("event", (event) => {
    if (event.code === "END") reload();
    if (event.code === "ERROR") console.error(event.error?.message ?? event.error);
  });
}

console.log(`Watching for changes. Live reload on ws://localhost:${PORT}`);

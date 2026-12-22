/**
 * Development only: connects to `bun run watch` and reloads the extension after each rebuild.
 * The watcher pings every 20s, which also keeps the service worker from going idle.
 */
export const LIVE_RELOAD_PORT = 35730;

export function connectLiveReload(): void {
  const connect = () => {
    let ws: WebSocket;
    try {
      ws = new WebSocket(`ws://localhost:${LIVE_RELOAD_PORT}`);
    } catch {
      setTimeout(connect, 3000);
      return;
    }
    ws.onmessage = (event) => {
      if (event.data === "reload") chrome.runtime.reload();
    };
    ws.onclose = () => setTimeout(connect, 3000);
  };
  connect();
}

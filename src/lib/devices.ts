/**
 * Synced devices and their open tabs (chrome.sessions). These permissions are optional and
 * only requested when the user opens the Devices tab, so the install prompt stays minimal.
 */
const PERMISSIONS: chrome.permissions.Permissions = { permissions: ["sessions", "tabs"] };

export interface RemoteTab {
  key: string;
  url: string;
  title: string;
  lastModified: number; // ms
}

export interface RemoteDevice {
  name: string;
  lastSynced: number; // ms
  tabs: RemoteTab[];
}

export function hasDeviceAccess(): Promise<boolean> {
  return chrome.permissions.contains(PERMISSIONS);
}

/** Must be called from a click handler (Chrome requires a user gesture). */
export function requestDeviceAccess(): Promise<boolean> {
  return chrome.permissions.request(PERMISSIONS);
}

export function revokeDeviceAccess(): Promise<boolean> {
  return chrome.permissions.remove(PERMISSIONS);
}

export async function getDevices(): Promise<RemoteDevice[]> {
  const devices = await chrome.sessions.getDevices();
  return devices
    .map((device, d) => {
      const tabs: RemoteTab[] = [];
      let lastSynced = 0;
      for (const session of device.sessions) {
        const modified = session.lastModified * 1000;
        lastSynced = Math.max(lastSynced, modified);
        const sessionTabs = session.window?.tabs ?? (session.tab ? [session.tab] : []);
        for (const [t, tab] of sessionTabs.entries()) {
          if (!tab.url || !/^https?:/.test(tab.url)) continue;
          tabs.push({
            key: `${d}-${tabs.length}-${t}`,
            url: tab.url,
            title: tab.title || tab.url,
            lastModified: modified,
          });
        }
      }
      return { name: device.deviceName, lastSynced, tabs };
    })
    .sort((a, b) => b.lastSynced - a.lastSynced);
}

export function onDevicesChanged(listener: () => void): () => void {
  chrome.sessions.onChanged.addListener(listener);
  return () => chrome.sessions.onChanged.removeListener(listener);
}

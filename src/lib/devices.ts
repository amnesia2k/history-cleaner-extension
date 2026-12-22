/** Synced devices and the tabs open on them (chrome.sessions). */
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

export const OFFLINE_PAGES_CACHE = "paceup-pages-v1";
export const OFFLINE_SYNC_ROUTES = [
  "/app",
  "/app/tasks",
  "/app/projects",
  "/app/calendar",
  "/app/notifications",
  "/app/settings",
  "/app/billing",
];
const SETTINGS_KEY = "paceup:offline-settings";
const LAST_SYNC_KEY = "paceup:offline-last-sync";
export const OFFLINE_SETTINGS_EVENT = "paceup:offline-settings-changed";

export interface OfflineSettings {
  autoDownload: boolean;
  autoUpload: boolean;
}

export function getOfflineSettings(): OfflineSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OfflineSettings>;
      return { autoDownload: Boolean(parsed.autoDownload), autoUpload: parsed.autoUpload !== false };
    }
  } catch {
    /* storage unavailable */
  }
  return { autoDownload: false, autoUpload: true };
}

export function saveOfflineSettings(settings: OfflineSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    window.dispatchEvent(new Event(OFFLINE_SETTINGS_EVENT));
  } catch {
    /* storage unavailable */
  }
}

export function lastSyncAt(): number {
  try {
    return Number(window.localStorage.getItem(LAST_SYNC_KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
}

function markSynced(): void {
  try {
    window.localStorage.setItem(LAST_SYNC_KEY, String(Date.now()));
  } catch {
    /* storage unavailable */
  }
}

export function offlineCacheSupported(): boolean {
  return typeof window !== "undefined" && "caches" in window;
}

export async function syncPagesFromCloud(
  routes: string[] = OFFLINE_SYNC_ROUTES
): Promise<{ ok: number; failed: number }> {
  if (!offlineCacheSupported()) return { ok: 0, failed: routes.length };
  const cache = await caches.open(OFFLINE_PAGES_CACHE);
  let ok = 0;
  let failed = 0;
  for (const route of routes) {
    try {
      const response = await fetch(route, { credentials: "same-origin", cache: "reload" });
      const type = response.headers.get("content-type") ?? "";
      if (response.ok && type.includes("text/html")) {
        await cache.put(route, response);
        ok += 1;
      } else {
        failed += 1;
      }
    } catch {
      failed += 1;
    }
  }
  markSynced();
  return { ok, failed };
}

export async function clearOfflinePages(): Promise<void> {
  if (!offlineCacheSupported()) return;
  await caches.delete(OFFLINE_PAGES_CACHE);
  try {
    window.localStorage.removeItem(LAST_SYNC_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function shouldAutoDownload(maxAgeMs = 12 * 60 * 60 * 1000): boolean {
  return Date.now() - lastSyncAt() > maxAgeMs;
}

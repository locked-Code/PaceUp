"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  getOfflineSettings,
  OFFLINE_SETTINGS_EVENT,
  shouldAutoDownload,
  syncPagesFromCloud,
} from "@/lib/offline";
import { pendingChangeCount, uploadQueuedChanges } from "@/lib/offline-queue";
import { logEvent } from "@/lib/action-log";

const LAST_LOCATION_KEY = "paceup:last-location";
const RESUME_CHECKED_KEY = "paceup:resume-checked";
const RESUME_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function readLastLocation(): { path: string; at: number } | null {
  try {
    const raw = window.localStorage.getItem(LAST_LOCATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { path?: string; at?: number };
    if (typeof parsed.path !== "string" || !parsed.path.startsWith("/app")) return null;
    if (typeof parsed.at !== "number") return null;
    return { path: parsed.path, at: parsed.at };
  } catch {
    return null;
  }
}

export function OfflineSyncManager() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const router = useRouter();
  const lastLocation = React.useRef<{ path: string; at: number } | null>(null);
  const resumed = React.useRef(false);

  React.useEffect(() => {
    lastLocation.current = readLastLocation();
  }, []);

  React.useEffect(() => {
    if (!pathname.startsWith("/app")) return;
    try {
      if (pathname === "/app" && !search) return;
      window.localStorage.setItem(
        LAST_LOCATION_KEY,
        JSON.stringify({ path: search ? `${pathname}?${search}` : pathname, at: Date.now() })
      );
    } catch {
      /* storage unavailable */
    }
  }, [pathname, search]);

  React.useEffect(() => {
    if (pathname !== "/app" || resumed.current) return;
    resumed.current = true;
    try {
      if (window.sessionStorage.getItem(RESUME_CHECKED_KEY)) return;
      window.sessionStorage.setItem(RESUME_CHECKED_KEY, "1");
    } catch {
      return;
    }
    const last = lastLocation.current;
    if (!last || last.path === "/app" || Date.now() - last.at > RESUME_MAX_AGE) return;
    router.replace(last.path);
  }, [pathname, router]);

  React.useEffect(() => {
    const maybeDownload = () => {
      if (!navigator.onLine || !getOfflineSettings().autoDownload || !shouldAutoDownload()) return;
      void syncPagesFromCloud()
        .then((result) => {
          if (result.ok > 0) {
            logEvent("sync", "pages.downloaded", `Synced ${result.ok} page${result.ok === 1 ? "" : "s"} to this device for offline use.`, "success");
          }
        })
        .catch(() => undefined);
    };

    const upload = async (silent: boolean) => {
      if (!navigator.onLine || pendingChangeCount() === 0) return;
      if (silent && !getOfflineSettings().autoUpload) return;
      const result = await uploadQueuedChanges();
      if (result.uploaded > 0) {
        logEvent("sync", "changes.uploaded", `Uploaded ${result.uploaded} offline change${result.uploaded === 1 ? "" : "s"} to the cloud.`, "success");
        if (!silent) {
          toast.success(`${result.uploaded} offline change${result.uploaded === 1 ? "" : "s"} uploaded.`);
        }
        router.refresh();
      }
      if (result.failed > 0) {
        logEvent("sync", "changes.upload_failed", `${result.failed} offline change${result.failed === 1 ? "" : "s"} stayed queued after an upload attempt.`, "failed");
        toast.error(
          `${result.failed} offline change${result.failed === 1 ? "" : "s"} could not upload yet. They stay saved on this device.`
        );
      }
    };

    const onOnline = () => {
      void upload(true).then(() => {
        const remaining = pendingChangeCount();
        if (remaining > 0) {
          toast.message("You are back online", {
            description: `${remaining} change${remaining === 1 ? "" : "s"} saved on this device are waiting to upload.`,
            action: { label: "Upload now", onClick: () => void upload(false) },
          });
        }
      });
      maybeDownload();
    };

    const onOffline = () => {
      toast.message("You are offline", {
        description:
          "Synced pages stay readable. Task status changes and comments are saved on this device and upload when you reconnect.",
      });
    };

    const onSettings = () => maybeDownload();

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener(OFFLINE_SETTINGS_EVENT, onSettings);
    if (navigator.onLine) {
      void upload(true);
      maybeDownload();
    }
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener(OFFLINE_SETTINGS_EVENT, onSettings);
    };
  }, [router]);

  return null;
}

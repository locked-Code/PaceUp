"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

/**
 * Subscribes to the server-sent event stream scoped to the signed-in member's
 * channels and refreshes server-rendered data when something changes.
 * Events never carry privileged data — only ids and short summaries.
 */
export function LiveRefresh() {
  const router = useRouter();

  React.useEffect(() => {
    let source: EventSource | null = null;
    let stopped = false;
    let reconnect: ReturnType<typeof setTimeout> | undefined;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;

    function scheduleRefresh() {
      if (refreshTimer) return;
      refreshTimer = setTimeout(() => {
        refreshTimer = undefined;
        router.refresh();
      }, 1200);
    }

    function connect() {
      source = new EventSource("/api/realtime/stream");
      source.onmessage = (message) => {
        try {
          const event = JSON.parse(message.data) as { type?: string };
          if (event.type) scheduleRefresh();
        } catch {
          /* ignore malformed frames */
        }
      };
      source.onerror = () => {
        source?.close();
        source = null;
        if (!stopped) reconnect = setTimeout(connect, 5000);
      };
    }

    connect();
    return () => {
      stopped = true;
      source?.close();
      if (reconnect) clearTimeout(reconnect);
      if (refreshTimer) clearTimeout(refreshTimer);
    };
  }, [router]);

  return null;
}

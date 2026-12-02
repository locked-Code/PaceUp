"use client";

import * as React from "react";

const POLL_MS = 30_000;
const HEARTBEAT_MS = 60_000;

interface PresenceState {
  online: Set<string>;
}

const PresenceContext = React.createContext<PresenceState>({ online: new Set() });

export function usePresence(): PresenceState {
  return React.useContext(PresenceContext);
}

/**
 * Heartbeats this tab's presence and polls the team's online ids.
 * Presence is advisory UI only — it never gates access to anything.
 */
export function PresenceProvider({
  currentUserId,
  children,
}: {
  currentUserId: string;
  children: React.ReactNode;
}) {
  const [online, setOnline] = React.useState<Set<string>>(() => new Set([currentUserId]));

  React.useEffect(() => {
    let stopped = false;

    async function load() {
      try {
        const res = await fetch("/api/presence", { cache: "no-store" });
        if (!res.ok || stopped) return;
        const data = (await res.json()) as { online?: string[] };
        if (!Array.isArray(data.online) || stopped) return;
        setOnline(new Set([currentUserId, ...data.online]));
      } catch {
        /* transient network failure; next poll retries */
      }
    }

    function beat() {
      void fetch("/api/presence/heartbeat", { method: "POST", keepalive: true }).catch(() => {});
    }

    function leave() {
      try {
        navigator.sendBeacon("/api/presence/offline");
      } catch {
        void fetch("/api/presence/offline", { method: "POST", keepalive: true }).catch(() => {});
      }
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") {
        beat();
        void load();
      }
    }

    beat();
    void load();
    const poll = window.setInterval(() => void load(), POLL_MS);
    const heartbeat = window.setInterval(beat, HEARTBEAT_MS);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", leave);

    return () => {
      stopped = true;
      window.clearInterval(poll);
      window.clearInterval(heartbeat);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [currentUserId]);

  const value = React.useMemo(() => ({ online }), [online]);
  return <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>;
}
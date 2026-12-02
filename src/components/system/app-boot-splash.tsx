"use client";

import * as React from "react";
import { AnalogClock } from "@/components/system/analog-clock";
import { Button } from "@/components/ui/button";
import { PASSCODE_UNLOCKED_EVENT } from "@/lib/app-events";
import { cn } from "@/lib/utils";

const MIN_SPLASH_MS = 900;
const SPLASH_FADE_MS = 500;

type Connection = "online" | "offline" | "restored";

export function AppBootSplash({ holdForUnlock = false }: { holdForUnlock?: boolean }) {
  const [mounted, setMounted] = React.useState(true);
  const [visible, setVisible] = React.useState(true);
  const [booted, setBooted] = React.useState(false);
  const [connection, setConnection] = React.useState<Connection>("online");
  const [continueOffline, setContinueOffline] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    let armed = false;
    let settled = false;
    let revealTimer = 0;
    let fallbackTimer = 0;
    let startedAt = performance.now();

    const reveal = () => {
      if (cancelled) return;
      const wait = Math.max(0, MIN_SPLASH_MS - (performance.now() - startedAt));
      revealTimer = window.setTimeout(() => {
        if (!cancelled) setBooted(true);
      }, wait);
    };

    const settle = () => {
      if (cancelled || settled) return;
      settled = true;
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      const fonts = "fonts" in document ? document.fonts.ready : Promise.resolve();
      const fontDeadline = new Promise<void>((resolve) => window.setTimeout(resolve, 1200));
      void Promise.race([fonts, fontDeadline]).then(reveal, reveal);
    };

    const arm = () => {
      if (cancelled || armed) return;
      armed = true;
      startedAt = performance.now();
      fallbackTimer = window.setTimeout(settle, 12000);
      if (document.readyState === "complete") settle();
      else window.addEventListener("load", settle, { once: true });
    };

    const hold = holdForUnlock && window.location.pathname.startsWith("/app");
    if (hold) window.addEventListener(PASSCODE_UNLOCKED_EVENT, arm, { once: true });
    else arm();

    return () => {
      cancelled = true;
      if (revealTimer) window.clearTimeout(revealTimer);
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      window.removeEventListener("load", settle);
      window.removeEventListener(PASSCODE_UNLOCKED_EVENT, arm);
    };
  }, [holdForUnlock]);

  React.useEffect(() => {
    const update = () => {
      if (!navigator.onLine) {
        setConnection("offline");
        return;
      }
      setConnection((previous) => (previous === "offline" ? "restored" : previous));
    };
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  React.useEffect(() => {
    if (connection === "online") return;
    let cancelled = false;

    const probe = async () => {
      try {
        const response = await fetch(`/manifest.webmanifest?probe=${Date.now()}`, { cache: "no-store" });
        if (response.ok && !cancelled) {
          setConnection((previous) => (previous === "offline" ? "restored" : previous));
        }
      } catch {
        /* still offline; the next probe will try again */
      }
    };

    const timer = window.setInterval(probe, 12_000);
    window.addEventListener("online", probe);
    void probe();
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("online", probe);
    };
  }, [connection]);

  const offline = connection !== "online";
  const blocked = !booted || (offline && !continueOffline);

  React.useEffect(() => {
    if (blocked) {
      setMounted(true);
      setVisible(true);
      return;
    }
    setVisible(false);
    const timer = window.setTimeout(() => setMounted(false), SPLASH_FADE_MS);
    return () => window.clearTimeout(timer);
  }, [blocked]);

  React.useEffect(() => {
    if (!mounted) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mounted]);

  if (!mounted) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={!booted}
      className={cn(
        "fixed inset-0 z-[300] flex flex-col items-center justify-center overflow-hidden bg-background px-6 transition-opacity duration-500",
        visible ? "opacity-100" : "pointer-events-none opacity-0"
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 42%, hsl(var(--primary) / 0.12), transparent 58%)",
        }}
      />
      <div className="relative flex w-full max-w-sm flex-col items-center text-center">
        <AnalogClock className="w-[min(74vw,42dvh,360px)]" />
        <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.34em] text-muted-foreground">
          Your time is now
        </p>
        {offline ? (
          <div className="mt-6 w-full max-w-xs text-center">
            <h1 className="text-lg font-semibold tracking-tight">
              {connection === "restored" ? "Back online" : "You are offline"}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {connection === "restored"
                ? "Your connection is back. Refresh to continue where you left off."
                : "PaceUp is trying to reconnect. You can wait, or continue with what is already available on this device."}
            </p>
            <div className="mt-5 flex w-full flex-col gap-2">
              <Button size="lg" onClick={() => window.location.reload()}>
                Tap to refresh
              </Button>
              {connection === "offline" && (
                <Button size="lg" variant="outline" disabled={!booted} onClick={() => setContinueOffline(true)}>
                  Go offline
                </Button>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.34em] text-muted-foreground">
            Loading PaceUp
          </p>
        )}
      </div>
    </div>
  );
}
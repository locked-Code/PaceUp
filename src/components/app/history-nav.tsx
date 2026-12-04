"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const INDEX_KEY = "paceup_nav_index";
const scrollKey = (pathname: string) => `paceup_scroll:${pathname}`;

/**
 * Browser-style back/forward for the app shell. Next.js does not expose history
 * depth, so we track it in sessionStorage and restore scroll for entries the
 * member returns to. Positions are best-effort because content height can change.
 */
export function HistoryNav({ className }: { className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [canBack, setCanBack] = React.useState(false);
  const [canForward, setCanForward] = React.useState(false);
  const indexRef = React.useRef(0);
  const popRef = React.useRef(false);
  const pendingScrollRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    try {
      const saved = Number(window.sessionStorage.getItem(INDEX_KEY) ?? "0");
      indexRef.current = Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      indexRef.current = 0;
    }
    setCanBack(indexRef.current > 0);
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);

  React.useEffect(() => {
    const onPop = () => {
      popRef.current = true;
      setCanForward(true);
      pendingScrollRef.current = window.location.pathname;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  React.useEffect(() => {
    const key = scrollKey(pathname);
    const onScroll = () => {
      try {
        window.sessionStorage.setItem(key, String(window.scrollY));
      } catch {
        /* storage may be blocked */
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [pathname]);

  React.useEffect(() => {
    const wasPop = popRef.current;
    popRef.current = false;
    if (!wasPop) {
      indexRef.current += 1;
      try {
        window.sessionStorage.setItem(INDEX_KEY, String(indexRef.current));
      } catch {
        /* ignore */
      }
      setCanBack(true);
      setCanForward(false);
    }
    const restoreTarget = pendingScrollRef.current;
    pendingScrollRef.current = null;
    const timer = window.setTimeout(() => {
      if (restoreTarget) {
        let top = 0;
        try {
          top = Number(window.sessionStorage.getItem(scrollKey(restoreTarget)) ?? "0") || 0;
        } catch {
          top = 0;
        }
        window.scrollTo({ top });
      } else {
        window.scrollTo({ top: 0 });
      }
    }, 90);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return (
    <div className={cn("flex items-center gap-0.5", className)}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8"
        onClick={() => {
          if (!canBack) return;
          router.back();
        }}
        disabled={!canBack}
        aria-label="Go back"
        title="Back"
      >
        <ArrowLeft className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8"
        onClick={() => {
          if (!canForward) return;
          router.forward();
        }}
        disabled={!canForward}
        aria-label="Go forward"
        title="Forward"
      >
        <ArrowRight className="size-4" />
      </Button>
    </div>
  );
}
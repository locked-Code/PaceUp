"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { MiniClockLoader } from "@/components/system/mini-clock-loader";
import { LOADER_BEGIN, LOADER_END, ROUTE_LOADER_ID } from "@/lib/loader-events";
import { cn } from "@/lib/utils";

const MIN_VISIBLE_MS = 360;
const FADE_MS = 220;
const ROUTE_SAFETY_MS = 15000;

export function NavigationLoader() {
  const pathname = usePathname();
  const [mounted, setMounted] = React.useState(false);
  const [visible, setVisible] = React.useState(false);
  const activeIds = React.useRef(new Set<string>());
  const shownAt = React.useRef(0);
  const hideTimer = React.useRef<number | null>(null);
  const unmountTimer = React.useRef<number | null>(null);
  const routeSafety = React.useRef<number | null>(null);
  const startHref = React.useRef("");
  const pathRef = React.useRef(pathname);

  const begin = React.useCallback((id: string) => {
    const wasIdle = activeIds.current.size === 0;
    activeIds.current.add(id);
    if (!wasIdle) return;
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    if (unmountTimer.current) window.clearTimeout(unmountTimer.current);
    shownAt.current = Date.now();
    setMounted(true);
    setVisible(true);
  }, []);

  const hide = React.useCallback((immediate = false) => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    const elapsed = shownAt.current ? Date.now() - shownAt.current : MIN_VISIBLE_MS;
    const wait = immediate ? 0 : Math.max(0, MIN_VISIBLE_MS - elapsed);
    hideTimer.current = window.setTimeout(() => {
      setVisible(false);
      if (unmountTimer.current) window.clearTimeout(unmountTimer.current);
      unmountTimer.current = window.setTimeout(() => setMounted(false), FADE_MS);
    }, wait);
  }, []);

  const end = React.useCallback(
    (id: string) => {
      activeIds.current.delete(id);
      if (activeIds.current.size === 0) hide();
    },
    [hide]
  );

  const endRoute = React.useCallback(() => {
    if (routeSafety.current) window.clearTimeout(routeSafety.current);
    routeSafety.current = null;
    end(ROUTE_LOADER_ID);
  }, [end]);

  const beginRoute = React.useCallback(() => {
    startHref.current = window.location.href;
    begin(ROUTE_LOADER_ID);
    if (routeSafety.current) window.clearTimeout(routeSafety.current);
    routeSafety.current = window.setTimeout(endRoute, ROUTE_SAFETY_MS);
  }, [begin, endRoute]);

  React.useEffect(() => {
    const onBegin = (event: Event) => {
      const id = (event as CustomEvent<{ id?: string }>).detail?.id;
      if (id) begin(id);
    };
    const onEnd = (event: Event) => {
      const id = (event as CustomEvent<{ id?: string }>).detail?.id;
      if (id) end(id);
    };
    const onClick = (event: MouseEvent) => {
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor) return;
      if (anchor.dataset.noPreloader !== undefined) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.protocol !== "http:" && url.protocol !== "https:") return;
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      beginRoute();
    };

    document.addEventListener("click", onClick);
    window.addEventListener("popstate", beginRoute);
    window.addEventListener(LOADER_BEGIN, onBegin);
    window.addEventListener(LOADER_END, onEnd);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("popstate", beginRoute);
      window.removeEventListener(LOADER_BEGIN, onBegin);
      window.removeEventListener(LOADER_END, onEnd);
    };
  }, [begin, beginRoute, end]);

  React.useEffect(() => {
    if (pathRef.current === pathname) return;
    pathRef.current = pathname;
    // The URL updates a moment before the new tree paints; wait two frames so
    // the loader covers the actual transition, not just the push.
    let outer = 0;
    let inner = 0;
    outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() => endRoute());
    });
    return () => {
      window.cancelAnimationFrame(outer);
      window.cancelAnimationFrame(inner);
    };
  }, [pathname, endRoute]);

  React.useEffect(() => {
    if (!mounted) return;
    const timer = window.setInterval(() => {
      if (!activeIds.current.has(ROUTE_LOADER_ID)) return;
      if (window.location.href !== startHref.current) endRoute();
    }, 120);
    return () => window.clearInterval(timer);
  }, [mounted, endRoute]);

  React.useEffect(() => {
    return () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
      if (unmountTimer.current) window.clearTimeout(unmountTimer.current);
      if (routeSafety.current) window.clearTimeout(routeSafety.current);
    };
  }, []);

  if (!mounted) return null;

  return (
    <>
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none fixed inset-0 z-[240] bg-background/25 backdrop-blur-[2px] transition-opacity duration-200",
          visible ? "opacity-100" : "opacity-0"
        )}
      />
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "pointer-events-none fixed left-1/2 top-1/2 z-[250] -translate-x-1/2 -translate-y-1/2 transition-opacity duration-200",
          visible ? "opacity-100" : "opacity-0"
        )}
      >
        <div className="grid size-14 place-items-center rounded-full border border-border bg-card/95 shadow-pop backdrop-blur-md">
          <MiniClockLoader className="size-8" />
        </div>
        <span className="sr-only">Loading</span>
      </div>
    </>
  );
}
"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { logEvent } from "@/lib/action-log";

function labelOf(element: Element): string {
  const aria = element.getAttribute("aria-label") ?? element.getAttribute("title");
  if (aria) return aria;
  const text = (element as HTMLElement).innerText ?? element.textContent ?? "";
  return text.replace(/\s+/g, " ").trim().slice(0, 70);
}

function isDownloadLink(element: Element): boolean {
  const anchor = element.closest("a");
  if (!anchor) return false;
  return anchor.hasAttribute("download") || /\/api\/resources\/.+\/download/.test(anchor.getAttribute("href") ?? "");
}

export function ActionLogger() {
  const pathname = usePathname();
  const previousPath = React.useRef<string | null>(null);

  React.useEffect(() => {
    const path = pathname + window.location.search;
    if (previousPath.current !== path) {
      logEvent("navigation", "page.view", path, "info", path);
      previousPath.current = path;
    }
  }, [pathname]);

  React.useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (!target || target.closest("[data-log-skip]")) return;
      const control = target.closest("button, a, [role=button]");
      if (!control) return;
      const label = labelOf(control) || control.tagName.toLowerCase();
      if (isDownloadLink(control)) {
        // The resource download route logs the real file server-side; only
        // plain <a download> links need a client event.
        if (control.closest("a")?.getAttribute("href")?.startsWith("/api/resources/")) return;
        logEvent("download", "file.download", `Downloaded “${label}”.`, "started");
        return;
      }
      logEvent("click", control.tagName === "A" ? "link.click" : "button.click", label, "info");
    };

    const onChange = (event: Event) => {
      const target = event.target as HTMLInputElement | null;
      if (!target || target.type !== "file") return;
      const count = target.files?.length ?? 0;
      if (count === 0) return;
      const names = Array.from(target.files ?? [])
        .map((file) => file.name)
        .join(", ")
        .slice(0, 200);
      logEvent("upload", "file.select", `Selected ${count} file${count === 1 ? "" : "s"} to upload: ${names}.`, "info");
    };

    const onOnline = () => logEvent("offline", "connection.online", "Connection restored.", "success");
    const onOffline = () => logEvent("offline", "connection.offline", "Connection lost; further edits are kept on this device.", "failed");

    document.addEventListener("click", onClick, true);
    document.addEventListener("change", onChange, true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("change", onChange, true);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  return null;
}

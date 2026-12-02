"use client";

import * as React from "react";

export function PwaRegister() {
  React.useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof window === "undefined") return;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Installability is a progressive enhancement; failure is not fatal.
      });
    }
    if (window.location.pathname.startsWith("/login") && "caches" in window) {
      void caches.delete("paceup-pages-v1");
    }
  }, []);
  return null;
}
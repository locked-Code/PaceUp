"use client";

import * as React from "react";
import type { ThemeMode } from "@/lib/types";
import { ACCENT_PRESETS, getAccent } from "@/lib/accents";

interface ThemeContextValue {
  mode: ThemeMode;
  accentId: string;
  setMode: (mode: ThemeMode) => void;
  setAccent: (accentId: string) => void;
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null);

const MODE_CLASSES = ["theme-light", "theme-dark", "theme-midnight", "theme-black", "theme-graphite", "theme-system"];

function applyMode(mode: ThemeMode) {
  const root = document.documentElement;
  root.classList.remove(...MODE_CLASSES);
  root.classList.add(`theme-${mode}`);
}

function applyAccent(accentId: string) {
  const accent = getAccent(accentId);
  document.documentElement.style.setProperty("--primary", accent.hsl);
  document.documentElement.style.setProperty("--ring", accent.hsl);
  document.documentElement.style.setProperty("--primary-foreground", accent.foreground);
}

function persist(mode: ThemeMode, accentId: string) {
  const maxAge = 60 * 60 * 24 * 365;
  document.cookie = `paceup_theme=${mode}; path=/; max-age=${maxAge}; samesite=lax`;
  document.cookie = `paceup_accent=${accentId}; path=/; max-age=${maxAge}; samesite=lax`;
  try {
    window.localStorage.setItem("paceup_theme", mode);
    window.localStorage.setItem("paceup_accent", accentId);
  } catch {
    /* storage may be blocked */
  }
}

export function ThemeProvider({
  initialMode,
  initialAccent,
  authenticated,
  children,
}: {
  initialMode: ThemeMode;
  initialAccent: string;
  authenticated: boolean;
  children: React.ReactNode;
}) {
  const [mode, setModeState] = React.useState<ThemeMode>(initialMode);
  const [accentId, setAccentState] = React.useState(initialAccent);

  React.useEffect(() => {
    applyMode(initialMode);
    applyAccent(initialAccent);
  }, [initialMode, initialAccent]);

  const sync = React.useCallback(
    (nextMode: ThemeMode, nextAccent: string) => {
      persist(nextMode, nextAccent);
      if (!authenticated) return;
      void fetch("/api/preferences/theme", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ theme: nextMode, accent: nextAccent }),
        keepalive: true,
      }).catch(() => undefined);
    },
    [authenticated]
  );

  const setMode = React.useCallback(
    (next: ThemeMode) => {
      setModeState(next);
      applyMode(next);
      sync(next, accentId);
    },
    [accentId, sync]
  );

  const setAccent = React.useCallback(
    (next: string) => {
      if (!ACCENT_PRESETS.some((a) => a.id === next)) return;
      setAccentState(next);
      applyAccent(next);
      sync(mode, next);
    },
    [mode, sync]
  );

  return <ThemeContext.Provider value={{ mode, accentId, setMode, setAccent }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) {
    return {
      mode: "system",
      accentId: "paceup",
      setMode: () => undefined,
      setAccent: () => undefined,
    };
  }
  return ctx;
}

/** Applies a project's accent while this project screen is mounted. */
export function ProjectAccent({ color, children }: { color: string; children?: React.ReactNode }) {
  React.useEffect(() => {
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return;
    const root = document.documentElement;
    const previous = {
      primary: root.style.getPropertyValue("--primary"),
      ring: root.style.getPropertyValue("--ring"),
    };
    const hsl = hexToHsl(color);
    root.style.setProperty("--primary", hsl);
    root.style.setProperty("--ring", hsl);
    return () => {
      if (previous.primary) root.style.setProperty("--primary", previous.primary);
      if (previous.ring) root.style.setProperty("--ring", previous.ring);
    };
  }, [color]);
  return <>{children}</>;
}

export function hexToHsl(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
    }
    h /= 6;
  }
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}
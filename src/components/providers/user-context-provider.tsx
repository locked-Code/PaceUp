"use client";

import * as React from "react";
import { GEO_COOKIE, parseGeoContext, type GeoContext } from "@/lib/geo/context";
import { countryForTimeZone } from "@/lib/timezone-country";

export interface ClientConnection {
  effectiveType: string | null;
  downlinkMbps: number | null;
  rttMs: number | null;
  saveData: boolean;
}

export interface ClientContext {
  timeZone: string | null;
  utcOffsetMinutes: number | null;
  locale: string | null;
  languages: string[];
  viewportWidth: number;
  viewportHeight: number;
  screenWidth: number;
  screenHeight: number;
  devicePixelRatio: number;
  colorScheme: "light" | "dark" | null;
  connection: ClientConnection | null;
  platform: string | null;
}

/** Opt-in browser geolocation result. Session-only: never sent to the server. */
export interface PreciseLocation {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  timeZone: string | null;
  country: string | null;
  updatedAt: string;
}

interface UserContextValue {
  geo: GeoContext | null;
  client: ClientContext | null;
  precise: PreciseLocation | null;
  requestPreciseLocation: () => Promise<PreciseLocation | null>;
  ready: boolean;
}

const UserContext = React.createContext<UserContextValue>({
  geo: null,
  client: null,
  precise: null,
  requestPreciseLocation: async () => null,
  ready: false,
});

const BEACON_KEY = "paceup:telemetry-sent";
const PRECISE_KEY = "paceup:precise-location";

function readPreciseLocation(): PreciseLocation | null {
  try {
    const raw = window.sessionStorage.getItem(PRECISE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<PreciseLocation>;
    if (typeof data.latitude !== "number" || typeof data.longitude !== "number") return null;
    if (!Number.isFinite(data.latitude) || Math.abs(data.latitude) > 90) return null;
    if (!Number.isFinite(data.longitude) || Math.abs(data.longitude) > 180) return null;
    return {
      latitude: data.latitude,
      longitude: data.longitude,
      accuracy: typeof data.accuracy === "number" ? data.accuracy : null,
      timeZone: typeof data.timeZone === "string" ? data.timeZone : null,
      country: typeof data.country === "string" ? data.country : null,
      updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function readGeoCookie(): GeoContext | null {
  try {
    const match = document.cookie
      .split("; ")
      .find((row) => row.startsWith(`${GEO_COOKIE}=`));
    if (!match) return null;
    return parseGeoContext(decodeURIComponent(match.slice(GEO_COOKIE.length + 1)));
  } catch {
    return null;
  }
}

function readClientContext(): ClientContext {
  const nav = navigator as Navigator & {
    connection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean };
  };
  let timeZone: string | null = null;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    timeZone = null;
  }
  const connection = nav.connection
    ? {
        effectiveType: nav.connection.effectiveType ?? null,
        downlinkMbps: typeof nav.connection.downlink === "number" ? nav.connection.downlink : null,
        rttMs: typeof nav.connection.rtt === "number" ? nav.connection.rtt : null,
        saveData: Boolean(nav.connection.saveData),
      }
    : null;
  return {
    timeZone,
    utcOffsetMinutes: -new Date().getTimezoneOffset(),
    locale: navigator.language || null,
    languages: [...(navigator.languages ?? [])],
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    screenWidth: window.screen?.width ?? 0,
    screenHeight: window.screen?.height ?? 0,
    devicePixelRatio: window.devicePixelRatio ?? 1,
    colorScheme: window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
    connection,
    platform: navigator.platform || null,
  };
}

/**
 * Combines the IP-derived geo cookie (server-set) with browser facts gathered
 * after hydration, and sends one anonymous telemetry beacon per session.
 */
export function UserContextProvider({
  initialGeo,
  children,
}: {
  initialGeo: GeoContext | null;
  children: React.ReactNode;
}) {
  const [geo, setGeo] = React.useState<GeoContext | null>(initialGeo);
  const [client, setClient] = React.useState<ClientContext | null>(null);
  const [precise, setPrecise] = React.useState<PreciseLocation | null>(null);

  React.useEffect(() => {
    const nextClient = readClientContext();
    setClient(nextClient);
    setPrecise(readPreciseLocation());
    if (!initialGeo) setGeo(readGeoCookie());

    try {
      if (window.sessionStorage.getItem(BEACON_KEY)) return;
      window.sessionStorage.setItem(BEACON_KEY, "1");
      void fetch("/api/telemetry", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          path: window.location.pathname,
          referrer: document.referrer || null,
          client: nextClient,
        }),
        keepalive: true,
      }).catch(() => undefined);
    } catch {
      /* Storage or network blocked: telemetry is optional. */
    }
  }, [initialGeo]);

  const requestPreciseLocation = React.useCallback(async (): Promise<PreciseLocation | null> => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return null;
    const { isDeviceAllowed } = await import("@/lib/device-access");
    if (!isDeviceAllowed("location")) return null;
    const position = await new Promise<GeolocationPosition | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (next) => resolve(next),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 }
      );
    });
    if (!position) return null;
    const { latitude, longitude, accuracy } = position.coords;
    let timeZone: string | null = null;
    try {
      const { default: lookup } = await import("tz-lookup");
      timeZone = lookup(latitude, longitude);
    } catch {
      timeZone = null;
    }
    const next: PreciseLocation = {
      latitude,
      longitude,
      accuracy: Number.isFinite(accuracy) ? Math.round(accuracy) : null,
      timeZone,
      country: timeZone ? countryForTimeZone(timeZone) : null,
      updatedAt: new Date().toISOString(),
    };
    setPrecise(next);
    try {
      window.sessionStorage.setItem(PRECISE_KEY, JSON.stringify(next));
    } catch {
      /* Session storage can be blocked; the value still lives in memory. */
    }
    return next;
  }, []);

  const value = React.useMemo<UserContextValue>(
    () => ({ geo, client, precise, requestPreciseLocation, ready: client !== null }),
    [geo, client, precise, requestPreciseLocation]
  );

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export function useUserContext(): UserContextValue {
  return React.useContext(UserContext);
}

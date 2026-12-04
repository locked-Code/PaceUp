import { COUNTRY_CENTROIDS } from "@/lib/country-centroids";

export const GEO_COOKIE = "user_geo_context";
export const GEO_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24;

export type GeoSource = "vercel" | "cloudflare" | "ipinfo" | "ipapi" | "local" | "none";

/**
 * Approximate, IP-derived location context cached in a readable cookie so both
 * server and client components can use it without resolving on every request.
 * This is city-level context only — never a precise device location.
 */
export interface GeoContext {
  ip: string | null;
  city: string | null;
  region: string | null;
  /** ISO-3166 alpha-2, upper-case. */
  country: string | null;
  countryName: string | null;
  latitude: number | null;
  longitude: number | null;
  currency: string | null;
  timeZone: string | null;
  source: GeoSource;
  resolvedAt: string;
}

export function emptyGeoContext(overrides: Partial<GeoContext> = {}): GeoContext {
  return {
    ip: null,
    city: null,
    region: null,
    country: null,
    countryName: null,
    latitude: null,
    longitude: null,
    currency: null,
    timeZone: null,
    source: "none",
    resolvedAt: new Date().toISOString(),
    ...overrides,
  };
}

export function countryCentroid(code: string | null | undefined): [number, number] | null {
  if (!code) return null;
  return COUNTRY_CENTROIDS[code.trim().toUpperCase()] ?? null;
}

const MAX_COOKIE_BYTES = 1800;

export function serializeGeoContext(context: GeoContext): string {
  return JSON.stringify(context).slice(0, MAX_COOKIE_BYTES);
}

function cleanString(value: unknown, max = 80): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/[\u0000-\u001f]/g, "").trim().slice(0, max);
  return trimmed || null;
}

function cleanNumber(value: unknown, min: number, max: number): number | null {
  const num = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return Math.round(num * 1000) / 1000;
}

const SOURCES: GeoSource[] = ["vercel", "cloudflare", "ipinfo", "ipapi", "local", "none"];

export function parseGeoContext(raw: string | null | undefined): GeoContext | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return null;
    const source = SOURCES.includes(parsed.source as GeoSource) ? (parsed.source as GeoSource) : "none";
    const country = cleanString(parsed.country, 2)?.toUpperCase() ?? null;
    return {
      ip: cleanString(parsed.ip, 45),
      city: cleanString(parsed.city),
      region: cleanString(parsed.region),
      country,
      countryName: cleanString(parsed.countryName, 60),
      latitude: cleanNumber(parsed.latitude, -90, 90),
      longitude: cleanNumber(parsed.longitude, -180, 180),
      currency: cleanString(parsed.currency, 3)?.toUpperCase() ?? null,
      timeZone: cleanString(parsed.timeZone, 60),
      source,
      resolvedAt: cleanString(parsed.resolvedAt, 40) ?? new Date(0).toISOString(),
    };
  } catch {
    return null;
  }
}

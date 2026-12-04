import { countryCentroid, emptyGeoContext, type GeoContext } from "@/lib/geo/context";

const PRIVATE_IP =
  /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|fc|fd|fe80|0\.0\.0\.0$|localhost$)/i;

export function clientIpFrom(headers: Headers): string | null {
  const raw =
    headers.get("cf-connecting-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0] ??
    headers.get("x-real-ip") ??
    "";
  const ip = raw.trim();
  return ip && !PRIVATE_IP.test(ip) ? ip : null;
}

function decodeHeader(value: string | null): string | null {
  if (!value) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function withCentroid(context: GeoContext): GeoContext {
  if (context.latitude !== null && context.longitude !== null) return context;
  const centroid = countryCentroid(context.country);
  if (!centroid) return context;
  return { ...context, latitude: centroid[0], longitude: centroid[1] };
}

/** Trustworthy geo headers placed by the edge platform, when present. */
function fromPlatform(headers: Headers, ip: string | null): GeoContext | null {
  const vercelCountry = headers.get("x-vercel-ip-country");
  if (vercelCountry) {
    const lat = headers.get("x-vercel-ip-latitude");
    const lng = headers.get("x-vercel-ip-longitude");
    return withCentroid(
      emptyGeoContext({
        ip,
        city: decodeHeader(headers.get("x-vercel-ip-city")),
        region: decodeHeader(headers.get("x-vercel-ip-country-region")),
        country: vercelCountry.toUpperCase(),
        latitude: lat ? Number(lat) : null,
        longitude: lng ? Number(lng) : null,
        timeZone: headers.get("x-vercel-ip-timezone"),
        source: "vercel",
      })
    );
  }

  const cfCountry = headers.get("cf-ipcountry");
  if (cfCountry && cfCountry !== "XX" && cfCountry !== "T1") {
    return withCentroid(
      emptyGeoContext({
        ip,
        city: headers.get("cf-ipcity"),
        region: headers.get("cf-region"),
        country: cfCountry.toUpperCase(),
        timeZone: headers.get("cf-timezone"),
        source: "cloudflare",
      })
    );
  }

  return null;
}

interface IpapiResponse {
  city?: string;
  region?: string;
  country_code?: string;
  country_name?: string;
  latitude?: number;
  longitude?: number;
  currency?: string;
  timezone?: string;
  error?: boolean;
}

interface IpinfoResponse {
  city?: string;
  region?: string;
  country?: string;
  loc?: string;
  timezone?: string;
  bogon?: boolean;
}

async function fromIpapi(ip: string, resolvedIp: string): Promise<GeoContext | null> {
  const response = await fetch(`https://ipapi.co/${encodeURIComponent(ip)}/json/`, {
    headers: { accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(1200),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as IpapiResponse;
  if (data.error || !data.country_code) return null;
  return withCentroid(
    emptyGeoContext({
      ip: resolvedIp,
      city: data.city ?? null,
      region: data.region ?? null,
      country: data.country_code,
      countryName: data.country_name ?? null,
      latitude: typeof data.latitude === "number" ? data.latitude : null,
      longitude: typeof data.longitude === "number" ? data.longitude : null,
      currency: data.currency ?? null,
      timeZone: data.timezone ?? null,
      source: "ipapi",
    })
  );
}

async function fromIpinfo(ip: string, resolvedIp: string, token: string): Promise<GeoContext | null> {
  const response = await fetch(`https://ipinfo.io/${encodeURIComponent(ip)}/json?token=${encodeURIComponent(token)}`, {
    headers: { accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(1200),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as IpinfoResponse;
  if (data.bogon || !data.country) return null;
  const [lat, lng] = (data.loc ?? "").split(",").map(Number);
  return withCentroid(
    emptyGeoContext({
      ip: resolvedIp,
      city: data.city ?? null,
      region: data.region ?? null,
      country: data.country,
      latitude: Number.isFinite(lat) ? lat : null,
      longitude: Number.isFinite(lng) ? lng : null,
      timeZone: data.timezone ?? null,
      source: "ipinfo",
    })
  );
}

/**
 * Resolves approximate geo context. Never throws and never blocks a request
 * for long: platform headers first, then one free lookup with a short timeout,
 * then a quiet fallback.
 */
export async function resolveGeoContext(headers: Headers, ip: string | null): Promise<GeoContext> {
  const platform = fromPlatform(headers, ip);
  if (platform) return platform;

  if (!ip) {
    return emptyGeoContext({ source: "local" });
  }

  try {
    const token = process.env.IPINFO_TOKEN?.trim();
    if (token) {
      const viaIpinfo = await fromIpinfo(ip, ip, token);
      if (viaIpinfo) return viaIpinfo;
    }
    const viaIpapi = await fromIpapi(ip, ip);
    if (viaIpapi) return viaIpapi;
  } catch {
    /* Offline, rate-limited or slow: fall through to the quiet default. */
  }

  return emptyGeoContext({ ip, source: "none" });
}

/*
 * Client-only helper: one explicit device fix, resolved to a time zone and a
 * human-readable place. Coordinates are sent to BigDataCloud's free
 * reverse-geocode endpoint (no key) only to get the labels back; nothing else
 * leaves the browser until the member's own save action.
 */

export interface DeviceFix {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  timeZone: string | null;
  /** ISO-2 when resolvable. */
  country: string | null;
  region: string | null;
  city: string | null;
}

const GEOCODE_URL = "https://api.bigdatacloud.net/data/reverse-geocode-client";

function clean(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/[\u0000-\u001f]/g, "").trim().slice(0, max);
  return trimmed || null;
}

async function reverseGeocode(latitude: number, longitude: number): Promise<{ country: string | null; region: string | null; city: string | null }> {
  const fallback = { country: null, region: null, city: null };
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const response = await fetch(
      `${GEOCODE_URL}?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`,
      { signal: controller.signal, headers: { accept: "application/json" } }
    );
    window.clearTimeout(timer);
    if (!response.ok) return fallback;
    const data = (await response.json()) as Record<string, unknown>;
    const code = clean(data.countryCode, 2)?.toUpperCase() ?? null;
    return {
      country: code && /^[A-Z]{2}$/.test(code) ? code : null,
      region: clean(data.principalSubdivision, 80),
      city: clean(data.city, 80) ?? clean(data.locality, 80),
    };
  } catch {
    return fallback;
  }
}

/** Never prompts automatically: call from a click handler. Resolves null when denied. */
export async function captureDeviceFix(options?: { timeoutMs?: number }): Promise<DeviceFix | null> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) return null;
  // Respect the member's in-app device switch without prompting the browser.
  const { isDeviceAllowed } = await import("@/lib/device-access");
  if (!isDeviceAllowed("location")) return null;
  const position = await new Promise<GeolocationPosition | null>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (next) => resolve(next),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: options?.timeoutMs ?? 15_000, maximumAge: 300_000 }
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
  const place = await reverseGeocode(latitude, longitude);
  let country = place.country;
  if (!country && timeZone) {
    const { countryForTimeZone } = await import("@/lib/timezone-country");
    country = countryForTimeZone(timeZone);
  }
  return {
    latitude,
    longitude,
    accuracy: Number.isFinite(accuracy) ? Math.round(accuracy) : null,
    timeZone,
    country,
    region: place.region,
    city: place.city,
  };
}

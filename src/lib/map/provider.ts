export type MapProvider = "osm" | "openfreemap" | "google";

/**
 * NEXT_PUBLIC_MAP_PROVIDER:
 * - "osm" (default): raw OpenStreetMap raster tiles, drawn by MapLibre — free, keyless.
 * - "openfreemap": free keyless vector styles with proper dark themes.
 * - "google": Google Maps JS API — metered, needs NEXT_PUBLIC_GOOGLE_MAPS_API_KEY.
 */
export const MAP_PROVIDER: MapProvider = (() => {
  const value = process.env.NEXT_PUBLIC_MAP_PROVIDER?.trim().toLowerCase();
  return value === "google" || value === "openfreemap" ? value : "osm";
})();

/** Public browser key (restrict it to your origins in Google Cloud). Metered billing applies. */
export const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() || null;

/**
 * OSM raster template. Point NEXT_PUBLIC_OSM_TILE_URL at your own tile server for
 * heavy traffic; openstreetmap.org's tile policy forbids apps that lean on it at scale.
 */
export const OSM_TILE_URL =
  process.env.NEXT_PUBLIC_OSM_TILE_URL?.trim() || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

export function googleMapsEnabled(): boolean {
  return MAP_PROVIDER === "google" && Boolean(GOOGLE_MAPS_KEY);
}

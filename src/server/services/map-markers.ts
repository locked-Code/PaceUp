import { getStore } from "@/lib/db";
import type { MapMarker } from "@/lib/geography";

interface MarkerDoc {
  id: string;
  name?: string;
  title?: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  color?: string;
  /** Firestore GeoPoint from the Admin SDK, or its serialised form. */
  location?: { latitude?: number; longitude?: number; _latitude?: number; _longitude?: number } | null;
}

function coordinate(value: unknown, min: number, max: number): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

/** Reads admin-defined places from `map_markers`; supports GeoPoint and flat lat/lng fields. */
export async function loadMapMarkers(limit = 200): Promise<MapMarker[]> {
  const rows = await getStore().collection<MarkerDoc>("map_markers").find({ limit });
  const markers: MapMarker[] = [];
  for (const row of rows) {
    const latitude =
      coordinate(row.latitude, -90, 90) ??
      coordinate(row.location?.latitude ?? row.location?._latitude, -90, 90);
    const longitude =
      coordinate(row.longitude, -180, 180) ??
      coordinate(row.location?.longitude ?? row.location?._longitude, -180, 180);
    if (latitude === null || longitude === null) continue;
    markers.push({
      id: row.id,
      name: (row.name ?? row.title ?? "Marker").slice(0, 80),
      description: row.description?.slice(0, 280) ?? null,
      latitude,
      longitude,
      color: typeof row.color === "string" && /^#[0-9a-fA-F]{6}$/.test(row.color) ? row.color : null,
    });
  }
  return markers.sort((a, b) => a.name.localeCompare(b.name));
}

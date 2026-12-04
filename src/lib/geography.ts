import type { Continent } from "@/lib/geo";

export interface GeographyCountry {
  code: string;
  name: string;
  lat: number;
  lng: number;
  continent: Continent;
  members: number;
  online: number;
}

export interface GeographyContinent {
  continent: Continent;
  members: number;
  online: number;
}

/** Aggregated region row: position is the average of consenting members' fixes. */
export interface GeographyRegion {
  /** ISO-2 country code. */
  country: string;
  /** Human wording from reverse geocoding (e.g. "North-West"). */
  region: string;
  lat: number;
  lng: number;
  members: number;
  online: number;
}

export interface GeographySummary {
  countries: GeographyCountry[];
  continents: GeographyContinent[];
  regions: GeographyRegion[];
  totalMembers: number;
  locatedMembers: number;
  onlineMembers: number;
  excludedTestAccounts: number;
}

/** A point rendered on the interactive map (continent or country aggregate). */
export interface MapPoint {
  key: string;
  label: string;
  lat: number;
  lng: number;
  members: number;
  online: number;
  countries: number;
  /** The value of the active metric (members or online) used for sizing. */
  value: number;
  kind: "continent" | "country" | "region";
}

export interface MapSelf {
  lat: number;
  lng: number;
  label: string;
}

/** Admin-defined marker read from the `map_markers` collection (never a person). */
export interface MapMarker {
  id: string;
  name: string;
  description: string | null;
  latitude: number;
  longitude: number;
  color: string | null;
}

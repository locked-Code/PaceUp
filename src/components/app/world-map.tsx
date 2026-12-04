"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { ChevronRight, Globe2, MapPin, Radio, Search, X } from "lucide-react";
import type { GeographySummary, GeographyCountry, GeographyRegion, MapPoint, MapSelf, MapMarker } from "@/lib/geography";
import type { Continent } from "@/lib/geo";
import { COUNTRY_CENTROIDS, countryName } from "@/lib/countries";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LocalTime } from "@/components/app/local-time";
import { MAP_PROVIDER } from "@/lib/map/provider";
import { cn } from "@/lib/utils";

const MapSurface = dynamic(() => import("./map-surface"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[360px] w-full items-center justify-center rounded-lg border border-border bg-muted/30 text-[13px] text-muted-foreground">
      Loading map…
    </div>
  ),
});

export interface WorldMapProps {
  summary: GeographySummary;
  height?: number;
  emptyHint?: string;
  className?: string;
  /** The viewer's own profile country, used for the "my location" control. */
  selfCountry?: string | null;
  /** Saved places from Firestore (`map_markers`), loaded server-side. */
  markers?: MapMarker[];
}

type Level = "world" | "continent" | "country";

const CONTINENT_ANCHORS: Record<Continent, [number, number]> = {
  Africa: [2, 20],
  Europe: [50, 15],
  Asia: [34, 90],
  "North America": [45, -100],
  "South America": [-15, -60],
  Oceania: [-25, 140],
  Antarctica: [-75, 0],
  Unknown: [0, 0],
};

function weightedCentroid(countries: GeographyCountry[], weight: (c: GeographyCountry) => number, fallback: [number, number]) {
  let total = 0;
  let lat = 0;
  let lng = 0;
  for (const country of countries) {
    const w = Math.max(0, weight(country));
    if (w === 0) continue;
    total += w;
    lat += country.lat * w;
    lng += country.lng * w;
  }
  if (total === 0) return { lat: fallback[0], lng: fallback[1] };
  return { lat: lat / total, lng: lng / total };
}

/** Aggregate-only world map. Markers sit on country or continent centroids; nobody is pinpointed. */
export function WorldMap({ summary, height = 360, emptyHint, className, selfCountry, markers = [] }: WorldMapProps) {
  const router = useRouter();
  const [metric, setMetric] = React.useState<"members" | "online">("members");
  const [level, setLevel] = React.useState<Level>("world");
  const [continent, setContinent] = React.useState<Continent | null>(null);
  const [selectedCode, setSelectedCode] = React.useState<string | null>(null);
  const [selectedRegion, setSelectedRegion] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState("");

  React.useEffect(() => {
    const timer = setInterval(() => router.refresh(), 60_000);
    return () => clearInterval(timer);
  }, [router]);

  const value = React.useCallback(
    (country: GeographyCountry) => (metric === "online" ? country.online : country.members),
    [metric]
  );

  const continents = React.useMemo(
    () => [...summary.continents].sort((a, b) => (metric === "online" ? b.online - a.online : b.members - a.members)),
    [summary.continents, metric]
  );

  const matches = React.useCallback(
    (haystack: string) => haystack.toLowerCase().includes(query.trim().toLowerCase()),
    [query]
  );

  const scopedCountries = React.useMemo(
    () => (continent ? summary.countries.filter((c) => c.continent === continent) : summary.countries),
    [summary.countries, continent]
  );

  const selectedCountry = selectedCode ? summary.countries.find((c) => c.code === selectedCode) ?? null : null;

  const regionValue = React.useCallback(
    (region: GeographyRegion) => (metric === "online" ? region.online : region.members),
    [metric]
  );

  const countryRegions = React.useMemo(() => {
    if (!selectedCode) return [] as GeographyRegion[];
    return summary.regions
      .filter((region) => region.country === selectedCode)
      .sort((a, b) => regionValue(b) - regionValue(a) || a.region.localeCompare(b.region));
  }, [summary.regions, selectedCode, regionValue]);

  const regionMatches = React.useCallback(
    (region: GeographyRegion) => !query.trim() || matches(region.region),
    [query, matches]
  );

  const ranked = React.useMemo(() => {
    const base = level === "country" && selectedCountry ? [selectedCountry] : scopedCountries;
    const filtered = query.trim() ? base.filter((c) => matches(c.name) || matches(c.code)) : base;
    return [...filtered].sort((a, b) => value(b) - value(a) || a.name.localeCompare(b.name));
  }, [level, selectedCountry, scopedCountries, query, matches, value]);

  const points = React.useMemo<MapPoint[]>(() => {
    if (level === "world") {
      const result: MapPoint[] = [];
      for (const row of continents) {
        const members = summary.countries.filter((c) => c.continent === row.continent);
        const total = metric === "online" ? row.online : row.members;
        if (total <= 0) continue;
        const queryOk = !query.trim() || matches(row.continent) || members.some((c) => matches(c.name));
        if (!queryOk) continue;
        const center = weightedCentroid(members, value, CONTINENT_ANCHORS[row.continent] ?? CONTINENT_ANCHORS.Unknown);
        result.push({
          key: `continent:${row.continent}`,
          label: row.continent,
          lat: center.lat,
          lng: center.lng,
          members: row.members,
          online: row.online,
          countries: members.length,
          kind: "continent",
          value: total,
        });
      }
      return result;
    }

    if (level === "country" && selectedCountry) {
      const regions = countryRegions.filter((region) => regionMatches(region) && regionValue(region) > 0);
      if (regions.length > 0) {
        return regions.map((region) => ({
          key: `region:${region.country}:${region.region}`,
          label: region.region,
          lat: region.lat,
          lng: region.lng,
          members: region.members,
          online: region.online,
          countries: 1,
          kind: "region" as const,
          value: regionValue(region),
        }));
      }
      return [
        {
          key: selectedCountry.code,
          label: selectedCountry.name,
          lat: selectedCountry.lat,
          lng: selectedCountry.lng,
          members: selectedCountry.members,
          online: selectedCountry.online,
          countries: 1,
          kind: "country",
          value: value(selectedCountry),
        },
      ];
    }

    return ranked
      .filter((c) => value(c) > 0)
      .map((c) => ({
        key: c.code,
        label: c.name,
        lat: c.lat,
        lng: c.lng,
        members: c.members,
        online: c.online,
        countries: 1,
        kind: "country" as const,
        value: value(c),
      }));
  }, [
    level,
    selectedCountry,
    continents,
    ranked,
    summary.countries,
    countryRegions,
    regionMatches,
    regionValue,
    metric,
    query,
    matches,
    value,
  ]);

  const self = React.useMemo<MapSelf | null>(() => {
    const code = (selfCountry ?? "").toUpperCase();
    if (!code) return null;
    const match = summary.countries.find((c) => c.code === code);
    const centroid = match ? ([match.lat, match.lng] as [number, number]) : COUNTRY_CENTROIDS[code];
    if (!centroid) return null;
    return { lat: centroid[0], lng: centroid[1], label: countryName(code) };
  }, [selfCountry, summary.countries]);

  const fitToken =
    level === "country" && selectedCode
      ? selectedRegion
        ? `region:${selectedCode}:${selectedRegion}`
        : `country:${selectedCode}`
      : level === "continent"
        ? `continent:${continent}`
        : "world";

  const countryValues = React.useMemo(
    () =>
      Object.fromEntries(
        summary.countries.map((country) => [country.code, { members: country.members, online: country.online }])
      ),
    [summary.countries]
  );

  function goWorld() {
    setLevel("world");
    setContinent(null);
    setSelectedCode(null);
    setSelectedRegion(null);
  }

  function goContinent(next: Continent) {
    setLevel("continent");
    setContinent(next);
    setSelectedCode(null);
    setSelectedRegion(null);
  }

  function focusCountry(code: string) {
    const country = summary.countries.find((c) => c.code === code);
    setLevel("country");
    setSelectedCode(code);
    setSelectedRegion(null);
    if (country) setContinent(country.continent);
  }

  function focusRegion(name: string) {
    setSelectedRegion(name);
  }

  function handlePointClick(point: MapPoint) {
    if (point.kind === "continent") {
      goContinent(point.key.slice("continent:".length) as Continent);
      return;
    }
    if (point.kind === "region") {
      setSelectedRegion(point.label);
      return;
    }
    if (level === "continent") {
      focusCountry(point.key);
      return;
    }
    setSelectedCode(point.key);
  }

  const max = Math.max(1, ...ranked.map(value));
  const regionMax = Math.max(1, ...countryRegions.map(regionValue));
  const unlocated = Math.max(0, summary.totalMembers - summary.locatedMembers);

  if (summary.countries.length === 0) {
    return (
      <EmptyState
        icon={<Globe2 className="size-5" />}
        title="No located members yet"
        description={emptyHint ?? "Members appear here once they pick a country in settings or onboarding."}
        className={className}
      />
    );
  }

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
          <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5">
            <MapPin className="size-3" /> {summary.locatedMembers} located
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5">
            <Radio className="size-3 text-emerald-500" /> {summary.onlineMembers} online now
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5">
            <Globe2 className="size-3" /> {summary.countries.length} countries
          </span>
          {unlocated > 0 && <span>{unlocated} without a country</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant={metric === "members" ? "default" : "outline"} onClick={() => setMetric("members")}>
            Members
          </Button>
          <Button size="sm" variant={metric === "online" ? "default" : "outline"} onClick={() => setMetric("online")}>
            Online now
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Map level" className="flex items-center gap-1 text-[11px]">
          <button
            type="button"
            onClick={goWorld}
            className={cn("rounded px-1 py-0.5 hover:bg-accent", level === "world" ? "font-semibold text-foreground" : "text-muted-foreground")}
            aria-current={level === "world" ? "page" : undefined}
          >
            World
          </button>
          {continent && level !== "world" && (
            <>
              <ChevronRight className="size-3 text-muted-foreground" />
              <button
                type="button"
                onClick={() => goContinent(continent)}
                className={cn(
                  "rounded px-1 py-0.5 hover:bg-accent",
                  level === "continent" ? "font-semibold text-foreground" : "text-muted-foreground"
                )}
                aria-current={level === "continent" ? "page" : undefined}
              >
                {continent}
              </button>
            </>
          )}
          {level === "country" && selectedCountry && (
            <>
              <ChevronRight className="size-3 text-muted-foreground" />
              <button
                type="button"
                onClick={() => setSelectedRegion(null)}
                className={cn(
                  "rounded px-1 py-0.5 hover:bg-accent",
                  selectedRegion ? "text-muted-foreground" : "font-semibold text-foreground"
                )}
                aria-current={selectedRegion ? undefined : "page"}
              >
                {selectedCountry.name}
              </button>
              {selectedRegion && (
                <>
                  <ChevronRight className="size-3 text-muted-foreground" />
                  <span className="px-1 font-semibold text-foreground" aria-current="page">
                    {selectedRegion}
                  </span>
                </>
              )}
            </>
          )}
        </nav>

        <div className="flex gap-1 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={goWorld}
            className={cn(
              "whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] transition",
              level === "world" ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:bg-accent"
            )}
          >
            World
          </button>
          {continents.map((row) => {
            const active = level !== "world" && continent === row.continent;
            return (
              <button
                key={row.continent}
                type="button"
                onClick={() => goContinent(row.continent)}
                className={cn(
                  "whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] transition",
                  active ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:bg-accent"
                )}
              >
                {row.continent}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_280px]">
        <MapSurface
          points={points}
          selectedKey={
            level === "country" && selectedCode
              ? selectedRegion
                ? `region:${selectedCode}:${selectedRegion}`
                : selectedCode
              : null
          }
          self={self}
          markers={markers}
          fitToken={fitToken}
          height={height}
          metric={metric}
          values={countryValues}
          usCounties={level === "country" && selectedCode === "US"}
          onPointClick={handlePointClick}
          initialCenter={null}
        />

        <aside className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card" style={{ maxHeight: height }}>
          <div className="border-b border-border p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={level === "country" && countryRegions.length > 0 ? "Search regions…" : "Search this layer…"}
                aria-label={
                  level === "country" && countryRegions.length > 0
                    ? "Search regions in this country"
                    : "Search countries in this map layer"
                }
                className="h-8 w-full rounded-[4px] border border-input bg-background pl-7 pr-7 text-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {level === "country" && countryRegions.length > 0 ? (
              <div>
                <p className="px-2 pb-1 pt-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                  Regions with location enabled
                </p>
                {countryRegions.filter(regionMatches).length === 0 ? (
                  <p className="p-3 text-[12px] text-muted-foreground">No matches for “{query}”.</p>
                ) : (
                  <ul className="space-y-1">
                    {countryRegions.filter(regionMatches).map((region) => {
                      const current = selectedRegion === region.region;
                      const count = regionValue(region);
                      return (
                        <li key={`${region.country}:${region.region}`}>
                          <button
                            type="button"
                            onClick={() => focusRegion(region.region)}
                            aria-current={current ? "true" : undefined}
                            className={cn(
                              "w-full rounded-[4px] px-2 py-1.5 text-left transition hover:bg-accent",
                              current && "bg-primary/10 ring-1 ring-inset ring-primary/30"
                            )}
                          >
                            <span className="flex items-center justify-between gap-2">
                              <span className="truncate text-[12px] font-medium">{region.region}</span>
                              <span className="shrink-0 text-[11px] text-muted-foreground">
                                {metric === "online" ? `${region.online} online` : region.members}
                              </span>
                            </span>
                            <span className="mt-1 block h-1 overflow-hidden rounded-full bg-muted">
                              <span
                                className="block h-full rounded-full bg-primary"
                                style={{ width: `${Math.max(3, (count / regionMax) * 100)}%` }}
                              />
                            </span>
                            <span className="mt-0.5 block text-[10px] text-muted-foreground">
                              {region.members} member{region.members === 1 ? "" : "s"} · {region.online} online · average location
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ) : ranked.length === 0 ? (
              <p className="p-3 text-[12px] text-muted-foreground">No matches for “{query}”.</p>
            ) : (
              <ul className="space-y-1">
                {ranked.map((country) => {
                  const current = level === "country" && selectedCode === country.code;
                  const count = value(country);
                  return (
                    <li key={country.code}>
                      <button
                        type="button"
                        onClick={() => focusCountry(country.code)}
                        aria-current={current ? "true" : undefined}
                        className={cn(
                          "w-full rounded-[4px] px-2 py-1.5 text-left transition hover:bg-accent",
                          current && "bg-primary/10 ring-1 ring-inset ring-primary/30"
                        )}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-[12px] font-medium">{country.name}</span>
                          <span className="shrink-0 text-[11px] text-muted-foreground">
                            {metric === "online" ? `${country.online} online` : country.members}
                          </span>
                        </span>
                        <span className="mt-1 block h-1 overflow-hidden rounded-full bg-muted">
                          <span
                            className="block h-full rounded-full bg-primary"
                            style={{ width: `${Math.max(3, (count / max) * 100)}%` }}
                          />
                        </span>
                        <span className="mt-0.5 block text-[10px] text-muted-foreground">
                          {country.continent} · {country.members} member{country.members === 1 ? "" : "s"} ·{" "}
                          {country.online} online
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <p className="border-t border-border px-2 py-1.5 text-[10px] text-muted-foreground">
            <LocalTime className="block" />
            Country and region aggregates only. Region dots average the opt-in device locations of members in that
            region — no individual member is pinpointed.{" "}
            {MAP_PROVIDER === "google"
              ? "Base map by Google Maps. "
              : MAP_PROVIDER === "openfreemap"
                ? "Map data © OpenStreetMap contributors, vector tiles by OpenFreeMap. "
                : "Map data © OpenStreetMap contributors (free raster tiles). "}
            US county boundaries: U.S. Census Bureau (public domain).
          </p>
        </aside>
      </div>

      {metric === "online" && summary.onlineMembers === 0 && (
        <p className="text-[12px] text-muted-foreground">
          Nobody is online right now — switch to “Members” to see where your people are based.
        </p>
      )}
    </div>
  );
}

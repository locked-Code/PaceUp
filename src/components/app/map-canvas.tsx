"use client";

import * as React from "react";
import Map, {
  Layer,
  Marker,
  NavigationControl,
  Popup,
  ScaleControl,
  Source,
} from "react-map-gl/maplibre";
import type { MapLayerMouseEvent } from "react-map-gl/maplibre";
import type { Map as MaplibreMap, StyleSpecification } from "maplibre-gl";
import { setWorkerUrl } from "maplibre-gl";
import type { FeatureCollection, LineString } from "geojson";
import { Crosshair, Grid3x3, LocateFixed, Map as MapIcon, MapPin, Maximize, Minimize } from "lucide-react";
import { toast } from "sonner";
import "maplibre-gl/dist/maplibre-gl.css";
import type { MapMarker, MapPoint, MapSelf } from "@/lib/geography";
import { getAccent } from "@/lib/accents";
import { MAP_PROVIDER, OSM_TILE_URL } from "@/lib/map/provider";
import { useTheme } from "@/components/theme/theme-provider";
import { useUserContext } from "@/components/providers/user-context-provider";
import { cn } from "@/lib/utils";

// Next's chunked worker URL resolves to HTML, so MapLibre uses a static worker.
// Copied from maplibre-gl/dist/maplibre-gl-worker.mjs — refresh it when upgrading maplibre-gl.
if (typeof window !== "undefined") setWorkerUrl("/maplibre/worker.mjs");

export const MAP_MIN_ZOOM = 1;
export const MAP_MAX_ZOOM = 12;

const STYLE_LIGHT = "https://tiles.openfreemap.org/styles/liberty";
const STYLE_DARK = "https://tiles.openfreemap.org/styles/dark";

/** Keyless OpenStreetMap raster basemap (default). Attribution is rendered by MapLibre. */
function rasterStyle(dark: boolean): StyleSpecification {
  return {
    version: 8,
    sources: {
      osm: {
        type: "raster",
        tiles: [OSM_TILE_URL],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      },
    },
    layers: [
      { id: "osm-background", type: "background", paint: { "background-color": dark ? "#0b1220" : "#e7edf3" } },
      {
        id: "osm-tiles",
        type: "raster",
        source: "osm",
        paint: dark
          ? {
              "raster-saturation": -0.45,
              "raster-contrast": 0.08,
              "raster-brightness-min": 0.02,
              "raster-brightness-max": 0.62,
            }
          : { "raster-saturation": 0.05 },
      },
    ],
  };
}

const BASEMAP_LIGHT: string | StyleSpecification = MAP_PROVIDER === "openfreemap" ? STYLE_LIGHT : rasterStyle(false);
const BASEMAP_DARK: string | StyleSpecification = MAP_PROVIDER === "openfreemap" ? STYLE_DARK : rasterStyle(true);

const CONTROL =
  "flex size-8 items-center justify-center rounded-[4px] border border-border bg-card/95 text-foreground shadow-sm transition hover:bg-accent disabled:pointer-events-none disabled:opacity-40";

const DARK_MODES = new Set(["dark", "midnight", "black", "graphite"]);

function useMapTheme(): "light" | "dark" {
  const { mode } = useTheme();
  const [systemDark, setSystemDark] = React.useState(false);

  React.useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  if (mode === "system") return systemDark ? "dark" : "light";
  return DARK_MODES.has(mode) ? "dark" : "light";
}

const GRATICULE: FeatureCollection<LineString> = {
  type: "FeatureCollection",
  features: [
    ...Array.from({ length: 12 }, (_, index) => -180 + index * 30).map((lng) => ({
      type: "Feature" as const,
      properties: {},
      geometry: { type: "LineString" as const, coordinates: [[lng, -82], [lng, 82]] },
    })),
    ...Array.from({ length: 5 }, (_, index) => -60 + index * 30).map((lat) => ({
      type: "Feature" as const,
      properties: {},
      geometry: { type: "LineString" as const, coordinates: [[-180, lat], [180, lat]] },
    })),
  ],
};

export interface MapCanvasProps {
  points: MapPoint[];
  selectedKey: string | null;
  self: MapSelf | null;
  markers: MapMarker[];
  fitToken: string;
  height: number;
  metric: "members" | "online";
  /** Country code -> counts, for the choropleth (all countries, every level). */
  values: Record<string, { members: number; online: number }>;
  /** Show the full US county atlas layer (only when the United States is focused). */
  usCounties: boolean;
  onPointClick: (point: MapPoint) => void;
  initialCenter: { latitude: number; longitude: number } | null;
}

export default function MapCanvas({
  points,
  selectedKey,
  self,
  markers,
  fitToken,
  height,
  metric,
  values,
  usCounties,
  onPointClick,
  initialCenter,
}: MapCanvasProps) {
  const theme = useMapTheme();
  const { accentId } = useTheme();
  const { precise, requestPreciseLocation } = useUserContext();
  const dark = theme === "dark";
  const [map, setMap] = React.useState<MaplibreMap | null>(null);
  const [locating, setLocating] = React.useState(false);
  const [showGrid, setShowGrid] = React.useState(true);
  const [isFullscreen, setFullscreen] = React.useState(false);
  const [openMarker, setOpenMarker] = React.useState<MapMarker | null>(null);
  const [geo, setGeo] = React.useState<FeatureCollection | null>(null);
  const [labelLayerId, setLabelLayerId] = React.useState<string | undefined>(undefined);
  const [hoveredCode, setHoveredCode] = React.useState<string | null>(null);
  const [usCountyData, setUsCountyData] = React.useState<FeatureCollection | null>(null);
  const [showCounties, setShowCounties] = React.useState(true);
  const [hoveredCounty, setHoveredCounty] = React.useState<{ fips: string; name: string; state: string } | null>(null);
  const [fitTick, setFitTick] = React.useState(0);
  const shellRef = React.useRef<HTMLDivElement | null>(null);
  const hoveredRef = React.useRef<string | null>(null);
  const countyFipsRef = React.useRef<string | null>(null);
  const pointsRef = React.useRef(points);
  const fitTokenRef = React.useRef(fitToken);
  pointsRef.current = points;
  fitTokenRef.current = fitToken;

  React.useEffect(() => {
    let alive = true;
    fetch("/geo/countries.geojson")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: FeatureCollection | null) => {
        if (alive && data?.type === "FeatureCollection") setGeo(data);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  React.useEffect(() => {
    if (usCounties) setShowCounties(true);
  }, [usCounties]);

  React.useEffect(() => {
    if (!usCounties || !showCounties || usCountyData) return;
    let alive = true;
    fetch("/geo/us-counties.geojson")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: FeatureCollection | null) => {
        if (alive && data?.type === "FeatureCollection") setUsCountyData(data);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [usCounties, showCounties, usCountyData]);

  const accent = React.useMemo(() => {
    const match = getAccent(accentId).hsl.match(/^(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/);
    return match
      ? { h: Number(match[1]), s: Number(match[2]), l: Number(match[3]) }
      : { h: 238, s: 83, l: 67 };
  }, [accentId]);

  const fitToPoints = React.useCallback(() => {
    const current = pointsRef.current;
    if (!map || current.length === 0) return;
    if (fitTokenRef.current === "country:US") {
      map.fitBounds(
        [
          [-125, 24],
          [-66.5, 49.5],
        ],
        { padding: 20, duration: 700 }
      );
      return;
    }
    if (current.length === 1) {
      map.flyTo({
        center: [current[0].lng, current[0].lat],
        zoom: fitTokenRef.current.startsWith("region:")
          ? 9
          : fitTokenRef.current.startsWith("country:")
            ? 6
            : 4,
        duration: 700,
      });
      return;
    }
    const regionMatch = fitTokenRef.current.startsWith("region:")
      ? current.find((point) => point.key === fitTokenRef.current)
      : undefined;
    if (regionMatch) {
      map.flyTo({ center: [regionMatch.lng, regionMatch.lat], zoom: 9, duration: 700 });
      return;
    }
    const lngs = current.map((point) => point.lng);
    const lats = current.map((point) => point.lat);
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: 56, maxZoom: 5, duration: 700 }
    );
  }, [map]);

  React.useEffect(() => {
    if (map) fitToPoints();
    // fitToken (and Home/recenter via fitTick) drive refitting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitToken, fitTick, map]);

  const maxCountryValue = React.useMemo(
    () => Math.max(1, ...Object.values(values).map((row) => row[metric])),
    [values, metric]
  );

  const choropleth = React.useMemo<FeatureCollection | null>(() => {
    if (!geo) return null;
    return {
      type: "FeatureCollection",
      features: geo.features.map((feature) => {
        const code = String((feature.properties as { code?: string } | null)?.code ?? "");
        const row = code ? values[code] : undefined;
        const value = row ? row[metric] : 0;
        const intensity = value > 0 ? Math.sqrt(Math.min(1, value / maxCountryValue)) : 0;
        const alpha = value > 0 ? (0.12 + 0.43 * intensity) * (dark ? 1 : 0.9) : 0;
        return {
          ...feature,
          properties: {
            ...(feature.properties ?? {}),
            members: row?.members ?? 0,
            online: row?.online ?? 0,
            fill: `hsla(${accent.h}, ${accent.s}%, ${accent.l}%, ${alpha.toFixed(3)})`,
          },
        };
      }),
    };
  }, [geo, values, metric, maxCountryValue, accent, dark]);

  const countryAt = (event: MapLayerMouseEvent): string | null => {
    if (!map || !map.getLayer("country-fill")) return null;
    const features = map.queryRenderedFeatures(event.point, { layers: ["country-fill"] });
    const code = (features[0]?.properties as { code?: string } | undefined)?.code;
    return code || null;
  };

  function handleMapClick(event: MapLayerMouseEvent) {
    setOpenMarker(null);
    const code = countryAt(event);
    if (!code) return;
    const target = points.find((point) => point.kind === "country" && point.key === code);
    if (target) onPointClick(target);
  }

  function handleMapMove(event: MapLayerMouseEvent) {
    if (!map) return;
    if (showCounties && map.getLayer("county-line")) {
      const county = map.queryRenderedFeatures(event.point, { layers: ["county-line"] })[0];
      const props = county?.properties as { fips?: string; name?: string; state?: string } | undefined;
      const nextFips = typeof props?.fips === "string" ? props.fips : null;
      if (nextFips !== countyFipsRef.current) {
        countyFipsRef.current = nextFips;
        setHoveredCounty(
          nextFips && props?.name
            ? { fips: nextFips, name: String(props.name), state: String(props.state ?? "") }
            : null
        );
      }
    }
    const code = countryAt(event);
    if (code === hoveredRef.current) return;
    hoveredRef.current = code;
    setHoveredCode(code);
    map.getCanvas().style.cursor = code && pointsRef.current.some((point) => point.key === code) ? "pointer" : "";
  }

  function clearHover() {
    hoveredRef.current = null;
    countyFipsRef.current = null;
    setHoveredCode(null);
    setHoveredCounty(null);
    if (map) map.getCanvas().style.cursor = "";
  }

  React.useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === shellRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  React.useEffect(() => {
    if (!map) return;
    const container = map.getContainer();
    container.setAttribute("role", "application");
    container.setAttribute(
      "aria-label",
      "Member map. Drag to pan, scroll or pinch to zoom, drag with Ctrl or right button to rotate, use the compass to reset. Press Home to recenter."
    );
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Home") {
        event.preventDefault();
        fitToPoints();
      }
      if (event.key === "Escape") setOpenMarker(null);
    };
    container.addEventListener("keydown", onKey);
    return () => container.removeEventListener("keydown", onKey);
  }, [map, fitToPoints]);

  React.useEffect(() => {
    const shell = shellRef.current;
    if (!shell || !map) return;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => map.resize());
    });
    observer.observe(shell);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [map]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => map?.resize(), 120);
    return () => window.clearTimeout(timer);
  }, [isFullscreen, map]);

  async function toggleFullscreen() {
    const shell = shellRef.current;
    if (!shell) return;
    try {
      if (document.fullscreenElement === shell) await document.exitFullscreen();
      else await shell.requestFullscreen();
    } catch {
      /* Fullscreen can be blocked by policy; the map still works inline. */
    }
  }

  /** Explicit user gesture only: asks the browser for a precise fix, then flies there. */
  async function goToMyLocation() {
    if (!map || locating) return;
    setLocating(true);
    try {
      const spot = precise ?? (await requestPreciseLocation());
      if (!spot) {
        toast.error("Exact location unavailable", {
          description: "Permission was denied or the device could not get a fix. Centering on your profile country instead.",
        });
        if (self) map.flyTo({ center: [self.lng, self.lat], zoom: 6, duration: 700 });
        return;
      }
      map.flyTo({ center: [spot.longitude, spot.latitude], zoom: 9, duration: 800 });
    } finally {
      setLocating(false);
    }
  }

  const maxValue = Math.max(1, ...points.map((point) => point.value));
  const ordered = [...points.filter((point) => point.key !== selectedKey), ...points.filter((point) => point.key === selectedKey)];

  return (
    <div
      ref={shellRef}
      className={cn(
        "relative w-full overflow-hidden rounded-lg border border-border bg-background",
        isFullscreen && "rounded-none border-0"
      )}
      style={{ height: isFullscreen ? "100dvh" : height }}
    >
      <Map
        key={`${MAP_PROVIDER}-${theme}`}
        mapStyle={dark ? BASEMAP_DARK : BASEMAP_LIGHT}
        initialViewState={{
          longitude: initialCenter?.longitude ?? 20,
          latitude: initialCenter?.latitude ?? 10,
          zoom: initialCenter ? 5 : MAP_MIN_ZOOM,
        }}
        minZoom={MAP_MIN_ZOOM}
        maxZoom={MAP_MAX_ZOOM}
        dragPan
        dragRotate
        scrollZoom
        doubleClickZoom
        touchZoomRotate
        touchPitch
        keyboard
        onLoad={(event) => {
          setMap(event.target);
          const layers = event.target.getStyle()?.layers ?? [];
          setLabelLayerId(layers.find((layer) => layer.type === "symbol")?.id);
        }}
        onClick={handleMapClick}
        onMouseMove={handleMapMove}
        onMouseLeave={clearHover}
        style={{ width: "100%", height: "100%" }}
      >
        <NavigationControl position="top-right" showCompass showZoom visualizePitch />
        <ScaleControl position="bottom-left" unit="metric" maxWidth={120} />

        {choropleth && (
          <Source id="countries" type="geojson" data={choropleth}>
            <Layer
              id="country-fill"
              type="fill"
              beforeId={labelLayerId}
              paint={{ "fill-color": ["get", "fill"] }}
            />
            <Layer
              id="country-borders"
              type="line"
              beforeId={labelLayerId}
              paint={{
                "line-color": dark ? "rgba(203,213,225,0.22)" : "rgba(51,65,85,0.22)",
                "line-width": 0.6,
              }}
            />
            <Layer
              id="country-selected"
              type="line"
              beforeId={labelLayerId}
              filter={["==", ["get", "code"], selectedKey ?? "\u0000"]}
              paint={{
                "line-color": `hsla(${accent.h}, ${accent.s}%, ${accent.l}%, 0.95)`,
                "line-width": 2,
              }}
            />
            <Layer
              id="country-hover"
              type="line"
              beforeId={labelLayerId}
              filter={["==", ["get", "code"], hoveredCode ?? "\u0000"]}
              paint={{
                "line-color": dark ? "#ffffff" : "#0f172a",
                "line-opacity": 0.6,
                "line-width": 1.5,
              }}
            />
          </Source>
        )}

        {usCounties && showCounties && usCountyData && (
          <Source id="us-counties" type="geojson" data={usCountyData}>
            <Layer
              id="county-line"
              type="line"
              beforeId={labelLayerId}
              minzoom={3}
              paint={{
                "line-color": dark ? "rgba(226,232,240,0.38)" : "rgba(51,65,85,0.38)",
                "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.25, 6, 0.7, 9, 1.4],
              }}
            />
            <Layer
              id="county-hover"
              type="line"
              beforeId={labelLayerId}
              filter={["==", ["get", "fips"], hoveredCounty?.fips ?? "\u0000"]}
              paint={{
                "line-color": `hsla(${accent.h}, ${accent.s}%, ${accent.l}%, 0.95)`,
                "line-width": 2,
              }}
            />
          </Source>
        )}

        {showGrid && (
          <Source id="graticule" type="geojson" data={GRATICULE}>
            <Layer
              id="graticule-line"
              type="line"
              paint={{
                "line-color": dark ? "#cbd5e1" : "#475569",
                "line-opacity": dark ? 0.22 : 0.16,
                "line-width": 0.6,
              }}
            />
          </Source>
        )}

        {ordered.map((point) => {
          const selected = selectedKey === point.key;
          const size = Math.round(16 + (point.value / maxValue) * 18);
          return (
            <Marker key={point.key} longitude={point.lng} latitude={point.lat} anchor="center">
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onPointClick(point);
                }}
                aria-label={`${point.label}: ${point.members} members, ${point.online} online${
                  point.kind === "continent" ? `, ${point.countries} countries` : ""
                }. ${selected ? "Selected. " : ""}Activate to drill down.`}
                className={cn(
                  "group relative grid place-items-center rounded-full border-2 shadow-md transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected ? "border-amber-400" : "border-white/85"
                )}
                style={{
                  width: size,
                  height: size,
                  background: point.online > 0 ? "#10b981" : "#6366f1",
                  opacity: 0.92,
                  boxShadow: selected
                    ? "0 0 0 3px rgba(245,158,11,0.75), 0 0 18px rgba(245,158,11,0.4)"
                    : `0 0 0 5px ${point.online > 0 ? "rgba(16,185,129,0.16)" : "rgba(99,102,241,0.16)"}, 0 0 16px ${
                        point.online > 0 ? "rgba(16,185,129,0.4)" : "rgba(99,102,241,0.4)"
                      }`,
                }}
              >
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded border border-border bg-popover px-2 py-1 text-[11px] text-popover-foreground shadow-md group-hover:block group-focus-visible:block">
                  <span className="font-semibold">{point.label}</span>
                  <br />
                  {point.members} member{point.members === 1 ? "" : "s"} · {point.online} online
                  {point.kind === "continent" ? ` · ${point.countries} countries` : ""}
                </span>
              </button>
            </Marker>
          );
        })}

        {self && (
          <Marker longitude={self.lng} latitude={self.lat} anchor="center">
            <span
              className="group relative block size-3 rounded-full border-2 border-white/85 bg-sky-500 shadow-md"
              title={`You — ${self.label}, from your profile country`}
            >
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded border border-border bg-popover px-2 py-1 text-[11px] text-popover-foreground shadow-md group-hover:block">
                You — {self.label}
              </span>
            </span>
          </Marker>
        )}

        {precise && (
          <Marker longitude={precise.longitude} latitude={precise.latitude} anchor="center">
            <span
              className="relative flex size-5 items-center justify-center"
              title={`Exact device location${precise.accuracy ? ` (±${Math.round(precise.accuracy)} m)` : ""}${
                precise.timeZone ? ` · ${precise.timeZone}` : ""
              }. Stored in this browser session only.`}
            >
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-sky-400 opacity-50" />
              <span className="relative inline-flex size-3.5 rounded-full border-2 border-white bg-sky-500 shadow-md" />
            </span>
          </Marker>
        )}

        {markers.map((marker) => (
          <Marker key={marker.id} longitude={marker.longitude} latitude={marker.latitude} anchor="bottom">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setOpenMarker(marker);
              }}
              aria-label={`${marker.name}. Show details.`}
              className="flex flex-col items-center text-amber-500 drop-shadow"
            >
              <MapPin className="size-6 fill-amber-400" />
            </button>
          </Marker>
        ))}

        {openMarker && (
          <Popup
            longitude={openMarker.longitude}
            latitude={openMarker.latitude}
            anchor="top"
            offset={14}
            onClose={() => setOpenMarker(null)}
            closeOnClick={false}
            maxWidth="260px"
          >
            <div className="space-y-1 text-[12px]">
              <p className="font-semibold">{openMarker.name}</p>
              {openMarker.description && <p className="text-muted-foreground">{openMarker.description}</p>}
            </div>
          </Popup>
        )}
      </Map>

      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-[400]"
        style={{
          background: `radial-gradient(120% 90% at 25% 10%, hsl(var(--primary) / ${
            dark ? "0.10" : "0.05"
          }), transparent 58%)`,
        }}
      />

      {hoveredCounty && (
        <div className="pointer-events-none absolute bottom-2 left-1/2 z-[500] -translate-x-1/2 whitespace-nowrap rounded-[4px] border border-border bg-card/95 px-2.5 py-1 text-[11px] shadow-sm">
          <span className="font-medium text-foreground">{hoveredCounty.name}</span>
          {hoveredCounty.state ? <span className="text-muted-foreground"> · {hoveredCounty.state}</span> : null}
        </div>
      )}

      <div className="pointer-events-none absolute left-2 top-2 z-[500] max-w-[260px] rounded-[4px] border border-border bg-card/95 px-2.5 py-2 text-[11px] shadow-sm">
        <p className="font-semibold text-foreground">Member geography</p>
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-indigo-500" /> Members
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-emerald-500" /> Online
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full border border-amber-400" /> Selected
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-sky-500" /> You
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-px w-3 bg-slate-400" /> Grid
          </span>
          {usCounties && (
            <span className="inline-flex items-center gap-1">
              <span className="h-px w-3 bg-slate-500" /> US counties
            </span>
          )}
        </div>
        <div className="mt-1.5">
          <span
            className="block h-1.5 w-32 rounded-full"
            style={{
              background: `linear-gradient(to right, hsla(${accent.h}, ${accent.s}%, ${accent.l}%, 0.05), hsla(${accent.h}, ${accent.s}%, ${accent.l}%, 0.6))`,
            }}
          />
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            Countries shaded by {metric === "online" ? "online members" : "members"}
          </p>
        </div>
      </div>

      <div className="absolute bottom-6 right-2 z-[500] flex flex-col gap-1">
        <button
          type="button"
          className={CONTROL}
          onClick={() => setFitTick((tick) => tick + 1)}
          disabled={!map || points.length === 0}
          aria-label="Recenter on all mapped points"
          title="Recenter"
        >
          <Crosshair className="size-4" />
        </button>
        <button
          type="button"
          className={CONTROL}
          onClick={goToMyLocation}
          disabled={!map || locating}
          aria-label="Use my exact location"
          title={precise ? `My exact location${precise.timeZone ? ` (${precise.timeZone})` : ""}` : "My exact location (asks for permission)"}
        >
          <LocateFixed className={cn("size-4", precise && "text-sky-500", locating && "animate-pulse")} />
        </button>
        <button
          type="button"
          className={CONTROL}
          onClick={() => setShowGrid((value) => !value)}
          aria-pressed={showGrid}
          aria-label={showGrid ? "Hide coordinate grid" : "Show coordinate grid"}
          title="Coordinate grid"
        >
          <Grid3x3 className={cn("size-4", showGrid ? "text-primary" : "text-muted-foreground")} />
        </button>
        {usCounties && (
          <button
            type="button"
            className={CONTROL}
            onClick={() => setShowCounties((value) => !value)}
            aria-pressed={showCounties}
            aria-label={showCounties ? "Hide US county borders" : "Show US county borders"}
            title="US counties"
          >
            <MapIcon className={cn("size-4", showCounties ? "text-primary" : "text-muted-foreground")} />
          </button>
        )}
        <button
          type="button"
          className={CONTROL}
          onClick={toggleFullscreen}
          disabled={!map}
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
        >
          {isFullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
        </button>
      </div>

      <span className="sr-only" aria-live="polite">
        {points.length} marker{points.length === 1 ? "" : "s"} on the current layer
        {markers.length ? `, ${markers.length} saved place${markers.length === 1 ? "" : "s"}` : ""}.
      </span>
    </div>
  );
}

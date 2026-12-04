"use client";

/*
 * Optional, metered renderer (Google Maps JavaScript API). Only mounted when
 * NEXT_PUBLIC_MAP_PROVIDER=google AND NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is set.
 * The key is a browser-restricted Maps JS key; billing is per Google Cloud.
 */

import * as React from "react";
import { Crosshair, LocateFixed, Map as MapIcon, Maximize, Minimize } from "lucide-react";
import { toast } from "sonner";
import type { FeatureCollection } from "geojson";
import type { MapCanvasProps } from "./map-canvas";
import { GOOGLE_MAPS_KEY } from "@/lib/map/provider";
import { getAccent } from "@/lib/accents";
import { useTheme } from "@/components/theme/theme-provider";
import { useUserContext } from "@/components/providers/user-context-provider";
import { cn } from "@/lib/utils";

const CONTROL =
  "flex size-8 items-center justify-center rounded-[4px] border border-border bg-card/95 text-foreground shadow-sm transition hover:bg-accent disabled:pointer-events-none disabled:opacity-40";

const DARK_MODES = new Set(["dark", "midnight", "black", "graphite"]);

const CALLBACK = "__paceupGoogleMapsReady";

let loader: Promise<typeof google> | null = null;

function loadGoogleMaps(): Promise<typeof google> {
  const existing = (window as unknown as { google?: typeof google }).google;
  if (existing?.maps) return Promise.resolve(existing);
  if (loader) return loader;
  loader = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    (window as unknown as Record<string, unknown>)[CALLBACK] = () => resolve((window as unknown as { google: typeof google }).google);
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      GOOGLE_MAPS_KEY ?? ""
    )}&v=weekly&loading=async&callback=${CALLBACK}`;
    script.async = true;
    script.onerror = () => reject(new Error("Google Maps JavaScript API failed to load"));
    document.head.appendChild(script);
  });
  return loader;
}

/** Rough dark approximation; Google base maps cannot match app accent presets. */
const GOOGLE_DARK_STYLE: google.maps.MapTypeStyle[] = [
  { elementType: "geometry", stylers: [{ color: "#1a2233" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#1a2233" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#8b98ab" }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#2c3a52" }] },
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: "#151d2c" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#182235" }] },
  { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#66758c" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#243049" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#7c8aa0" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0b1220" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#54657f" }] },
];

export default function GoogleMapCanvas({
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
  const { mode, accentId } = useTheme();
  const { precise, requestPreciseLocation } = useUserContext();
  const [systemDark, setSystemDark] = React.useState(false);
  const [ready, setReady] = React.useState<"loading" | "ready" | "error">("loading");
  const [showCounties, setShowCounties] = React.useState(true);
  const [hoveredCounty, setHoveredCounty] = React.useState<{ name: string; state: string } | null>(null);
  const [isFullscreen, setFullscreen] = React.useState(false);
  const [locating, setLocating] = React.useState(false);
  const [fitTick, setFitTick] = React.useState(0);
  const [geo, setGeo] = React.useState<FeatureCollection | null>(null);
  const [countyData, setCountyData] = React.useState<FeatureCollection | null>(null);
  const shellRef = React.useRef<HTMLDivElement | null>(null);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<google.maps.Map | null>(null);
  const infoRef = React.useRef<google.maps.InfoWindow | null>(null);
  const countryLayerRef = React.useRef<google.maps.Data | null>(null);
  const countyLayerRef = React.useRef<google.maps.Data | null>(null);

  const dark = mode === "system" ? systemDark : DARK_MODES.has(mode);

  const pointsRef = React.useRef(points);
  const valuesRef = React.useRef(values);
  const selectedRef = React.useRef(selectedKey);
  const hoveredCode = React.useRef<string | null>(null);
  const countyFips = React.useRef<string | null>(null);
  const fitTokenRef = React.useRef(fitToken);
  pointsRef.current = points;
  valuesRef.current = values;
  selectedRef.current = selectedKey;
  fitTokenRef.current = fitToken;

  React.useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const accent = React.useMemo(() => {
    const match = getAccent(accentId).hsl.match(/^(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/);
    return match
      ? { h: Number(match[1]), s: Number(match[2]), l: Number(match[3]) }
      : { h: 238, s: 83, l: 67 };
  }, [accentId]);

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
    if (!usCounties || !showCounties || countyData) return;
    let alive = true;
    fetch("/geo/us-counties.geojson")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: FeatureCollection | null) => {
        if (alive && data?.type === "FeatureCollection") setCountyData(data);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [usCounties, showCounties, countyData]);

  // Load the SDK once, then create the map.
  React.useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === shellRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    loadGoogleMaps()
      .then((sdk) => {
        if (cancelled || !containerRef.current) return;
        mapRef.current = new sdk.maps.Map(containerRef.current, {
          center: { lat: initialCenter?.latitude ?? 20, lng: initialCenter?.longitude ?? 10 },
          zoom: initialCenter ? 5 : 2,
          minZoom: 1,
          maxZoom: 12,
          disableDefaultUI: true,
          gestureHandling: "greedy",
          clickableIcons: false,
          styles: dark ? GOOGLE_DARK_STYLE : null,
        });
        setReady("ready");
      })
      .catch(() => {
        if (!cancelled) setReady("error");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    mapRef.current?.setOptions({ styles: dark ? GOOGLE_DARK_STYLE : null });
  }, [dark]);

  const styleCountry = React.useCallback(
    (feature: google.maps.Data.Feature): google.maps.Data.StyleOptions => {
      const code = String(feature.getProperty("code") ?? "");
      const entry = valuesRef.current[code];
      const value = (metric === "online" ? entry?.online : entry?.members) ?? 0;
      const max = Math.max(1, ...Object.values(valuesRef.current).map((item) => (metric === "online" ? item.online : item.members)));
      const selected = selectedRef.current === code;
      const hovered = hoveredCode.current === code;
      const alpha = value > 0 ? Math.min(0.55, 0.12 + 0.43 * Math.sqrt(value / max)) : 0.03;
      return {
        fillColor: `hsl(${accent.h}, ${accent.s}%, ${accent.l}%)`,
        fillOpacity: alpha,
        strokeColor: selected
          ? `hsla(${accent.h}, ${accent.s}%, ${accent.l}%, 1)`
          : hovered
            ? dark
              ? "rgba(255,255,255,0.7)"
              : "rgba(15,23,42,0.7)"
            : dark
              ? "rgba(203,213,225,0.22)"
              : "rgba(51,65,85,0.22)",
        strokeWeight: selected || hovered ? 2 : 0.6,
        clickable: true,
      };
    },
    [accent.h, accent.s, accent.l, dark, metric]
  );

  // Countries data layer.
  React.useEffect(() => {
    const map = mapRef.current;
    if (!map || ready !== "ready" || !geo || !window.google?.maps) return;
    const layer = new google.maps.Data({ map });
    layer.addGeoJson(geo as unknown as object);
    layer.setStyle(styleCountry);
    const over = layer.addListener("mouseover", (event: google.maps.Data.MouseEvent) => {
      hoveredCode.current = String(event.feature.getProperty("code") ?? "");
      layer.setStyle(styleCountry);
      map.getDiv().style.cursor = "pointer";
    });
    const out = layer.addListener("mouseout", () => {
      hoveredCode.current = null;
      layer.setStyle(styleCountry);
      map.getDiv().style.cursor = "";
    });
    const click = layer.addListener("click", (event: google.maps.Data.MouseEvent) => {
      const code = String(event.feature.getProperty("code") ?? "");
      const point = pointsRef.current.find((item) => item.key === code);
      if (point) onPointClick(point);
    });
    countryLayerRef.current = layer;
    return () => {
      over.remove();
      out.remove();
      click.remove();
      layer.setMap(null);
      countryLayerRef.current = null;
    };
  }, [geo, ready, styleCountry, onPointClick]);

  React.useEffect(() => {
    countryLayerRef.current?.setStyle(styleCountry);
  }, [styleCountry, values, selectedKey]);

  // County outlines (stroke only, hidden below zoom 3 to mirror the vector map).
  const styleCounty = React.useCallback(
    (feature: google.maps.Data.Feature): google.maps.Data.StyleOptions => {
      const zoom = mapRef.current?.getZoom() ?? 0;
      const fips = String(feature.getProperty("fips") ?? "");
      const hovered = countyFips.current === fips;
      if (zoom < 3 && !hovered) return { strokeOpacity: 0, fillOpacity: 0, clickable: false };
      return {
        strokeColor: hovered ? `hsla(${accent.h}, ${accent.s}%, ${accent.l}%, 0.95)` : dark ? "rgba(226,232,240,0.38)" : "rgba(51,65,85,0.38)",
        strokeWeight: hovered ? 2 : zoom >= 9 ? 1.2 : zoom >= 6 ? 0.7 : 0.4,
        fillOpacity: 0,
        clickable: false,
      };
    },
    [accent.h, accent.s, accent.l, dark]
  );

  React.useEffect(() => {
    const map = mapRef.current;
    if (!map || ready !== "ready" || !usCounties || !showCounties || !countyData || !window.google?.maps) return;
    const layer = new google.maps.Data({ map });
    layer.addGeoJson(countyData as unknown as object);
    layer.setStyle(styleCounty);
    const over = layer.addListener("mouseover", (event: google.maps.Data.MouseEvent) => {
      countyFips.current = String(event.feature.getProperty("fips") ?? "");
      setHoveredCounty({
        name: String(event.feature.getProperty("name") ?? ""),
        state: String(event.feature.getProperty("state") ?? ""),
      });
      layer.setStyle(styleCounty);
    });
    const out = layer.addListener("mouseout", () => {
      countyFips.current = null;
      setHoveredCounty(null);
      layer.setStyle(styleCounty);
    });
    const zoom = map.addListener("zoom_changed", () => layer.setStyle(styleCounty));
    countyLayerRef.current = layer;
    return () => {
      over.remove();
      out.remove();
      zoom.remove();
      layer.setMap(null);
      countyLayerRef.current = null;
    };
  }, [usCounties, showCounties, countyData, ready, styleCounty]);

  // Bubble markers for aggregate points.
  React.useEffect(() => {
    const map = mapRef.current;
    if (!map || ready !== "ready" || !window.google?.maps) return;
    const maxValue = Math.max(1, ...points.map((point) => point.value));
    const created = points.map((point) => {
      const selected = selectedKey === point.key;
      const marker = new google.maps.Marker({
        map,
        position: { lat: point.lat, lng: point.lng },
        title: `${point.label}: ${point.members} members, ${point.online} online`,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 8 + (point.value / maxValue) * 9,
          fillColor: point.online > 0 ? "#10b981" : "#6366f1",
          fillOpacity: 0.92,
          strokeColor: selected ? "#fbbf24" : "#ffffff",
          strokeWeight: selected ? 3 : 2,
        },
        zIndex: selected ? 30 : 20,
      });
      marker.addListener("click", () => onPointClick(point));
      return marker;
    });
    return () => {
      created.forEach((marker) => marker.setMap(null));
    };
  }, [points, selectedKey, ready, onPointClick]);

  // Profile-country dot, exact-location dot and saved markers.
  React.useEffect(() => {
    const map = mapRef.current;
    if (!map || ready !== "ready" || !window.google?.maps) return;
    const created: google.maps.MVCObject[] = [];
    if (self) {
      created.push(
        new google.maps.Marker({
          map,
          position: { lat: self.lat, lng: self.lng },
          title: `You — ${self.label} (profile country)`,
          icon: { path: google.maps.SymbolPath.CIRCLE, scale: 6, fillColor: "#0ea5e9", fillOpacity: 1, strokeColor: "#ffffff", strokeWeight: 2 },
          zIndex: 25,
        })
      );
    }
    if (precise) {
      created.push(
        new google.maps.Marker({
          map,
          position: { lat: precise.latitude, lng: precise.longitude },
          title: `Exact device location${precise.accuracy ? ` (±${Math.round(precise.accuracy)} m)` : ""}. Stored in this browser session only.`,
          icon: { path: google.maps.SymbolPath.CIRCLE, scale: 8, fillColor: "#0ea5e9", fillOpacity: 1, strokeColor: "#ffffff", strokeWeight: 3 },
          zIndex: 40,
        })
      );
    }
    const saved = markers.map((marker) => {
      const pin = new google.maps.Marker({
        map,
        position: { lat: marker.latitude, lng: marker.longitude },
        title: marker.name,
        zIndex: 15,
      });
      pin.addListener("click", () => {
        const info = infoRef.current ?? new google.maps.InfoWindow();
        infoRef.current = info;
        info.setContent(
          `<div style="font-size:12px"><strong>${escapeHtml(marker.name)}</strong>${
            marker.description ? `<br/>${escapeHtml(marker.description)}` : ""
          }</div>`
        );
        info.open({ map, anchor: pin });
      });
      return pin;
    });
    created.push(...saved);
    return () => {
      created.forEach((overlay) => (overlay as google.maps.Marker).setMap(null));
      infoRef.current?.close();
    };
  }, [self, precise, markers, ready]);

  const fitToPoints = React.useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const current = pointsRef.current;
    if (fitTokenRef.current === "country:US") {
      map.fitBounds({ south: 24, west: -125, north: 49.5, east: -66.5 }, 20);
      return;
    }
    if (current.length === 0) return;
    if (current.length === 1) {
      map.panTo({ lat: current[0].lat, lng: current[0].lng });
      map.setZoom(fitTokenRef.current.startsWith("region:") ? 9 : fitTokenRef.current.startsWith("country:") ? 6 : 4);
      return;
    }
    const regionMatch = fitTokenRef.current.startsWith("region:")
      ? current.find((point) => point.key === fitTokenRef.current)
      : undefined;
    if (regionMatch) {
      map.panTo({ lat: regionMatch.lat, lng: regionMatch.lng });
      map.setZoom(9);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    current.forEach((point) => bounds.extend({ lat: point.lat, lng: point.lng }));
    map.fitBounds(bounds, 56);
  }, []);

  React.useEffect(() => {
    if (ready === "ready") fitToPoints();
  }, [fitTick, fitToken, ready, fitToPoints]);

  async function goToMyLocation() {
    const map = mapRef.current;
    if (!map || locating) return;
    setLocating(true);
    try {
      const spot = precise ?? (await requestPreciseLocation());
      if (!spot) {
        toast.error("Exact location unavailable", {
          description: "Permission was denied or the device could not get a fix. Centering on your profile country instead.",
        });
        if (self) {
          map.panTo({ lat: self.lat, lng: self.lng });
          map.setZoom(6);
        }
        return;
      }
      map.panTo({ lat: spot.latitude, lng: spot.longitude });
      map.setZoom(9);
    } finally {
      setLocating(false);
    }
  }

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

  return (
    <div
      ref={shellRef}
      className={cn(
        "relative w-full overflow-hidden rounded-lg border border-border bg-background",
        isFullscreen && "rounded-none border-0"
      )}
      style={{ height: isFullscreen ? "100dvh" : height }}
    >
      <div ref={containerRef} className="size-full" aria-label="Member map rendered with Google Maps" role="application" />

      {ready === "loading" && (
        <div className="absolute inset-0 grid place-items-center bg-background/70 text-[13px] text-muted-foreground">
          Loading Google Maps…
        </div>
      )}
      {ready === "error" && (
        <div className="absolute inset-0 grid place-items-center bg-background/90 p-6 text-center text-[13px] text-muted-foreground">
          Google Maps did not load. Check the API key, billing and allowed referrers, or set
          <code className="mx-1 rounded bg-muted px-1 py-0.5">NEXT_PUBLIC_MAP_PROVIDER=osm</code> for the free basemap.
        </div>
      )}

      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-[400]"
        style={{
          background: `radial-gradient(120% 90% at 25% 10%, hsl(var(--primary) / ${dark ? "0.10" : "0.05"}), transparent 58%)`,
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
          disabled={ready !== "ready" || points.length === 0}
          aria-label="Recenter on all mapped points"
          title="Recenter"
        >
          <Crosshair className="size-4" />
        </button>
        <button
          type="button"
          className={CONTROL}
          onClick={goToMyLocation}
          disabled={ready !== "ready" || locating}
          aria-label="Use my exact location"
          title={precise ? `My exact location${precise.timeZone ? ` (${precise.timeZone})` : ""}` : "My exact location (asks for permission)"}
        >
          <LocateFixed className={cn("size-4", precise && "text-sky-500", locating && "animate-pulse")} />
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
          disabled={ready !== "ready"}
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
        >
          {isFullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
        </button>
      </div>
    </div>
  );
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

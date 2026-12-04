"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { googleMapsEnabled, MAP_PROVIDER } from "@/lib/map/provider";
import MapCanvas, { type MapCanvasProps } from "./map-canvas";

const GoogleMapCanvas = dynamic(() => import("./google-map-canvas"), {
  ssr: false,
  loading: () => (
    <div className="grid h-[360px] w-full place-items-center rounded-lg border border-border bg-muted/40 text-[13px] text-muted-foreground">
      Loading map…
    </div>
  ),
});

let warned = false;

/** Picks the renderer from NEXT_PUBLIC_MAP_PROVIDER; Google only when a key is configured. */
export default function MapSurface(props: MapCanvasProps) {
  if (MAP_PROVIDER === "google" && googleMapsEnabled()) return <GoogleMapCanvas {...props} />;
  if (typeof window !== "undefined" && MAP_PROVIDER === "google" && !googleMapsEnabled() && !warned) {
    warned = true;
    console.warn(
      "NEXT_PUBLIC_MAP_PROVIDER=google but NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is empty; falling back to the free OpenStreetMap basemap."
    );
  }
  return <MapCanvas {...props} />;
}

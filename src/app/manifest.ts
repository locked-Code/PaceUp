import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PaceUp — Plan Smart. Move Forward.",
    short_name: "PaceUp",
    description:
      "International project management, task approvals and real-time team collaboration.",
    start_url: "/app",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0033FF",
    icons: [
      { src: "/brand/paceup-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/paceup-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}

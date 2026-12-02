import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "PaceUp — Plan Smart. Move Forward.",
    short_name: "PaceUp",
    description:
      "International project management, task approvals and real-time team collaboration.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    orientation: "any",
    lang: "en",
    dir: "ltr",
    categories: ["productivity", "business", "utilities"],
    background_color: "#ffffff",
    theme_color: "#0033FF",
    icons: [
      { src: "/brand/paceup-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/paceup-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/paceup-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Console", short_name: "Console", url: "/app" },
      { name: "My tasks", short_name: "Tasks", url: "/app/tasks" },
      { name: "Notifications", short_name: "Alerts", url: "/app/notifications" },
    ],
  };
}
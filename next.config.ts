import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  experimental: {
    serverActions: {
      bodySizeLimit: "27mb",
    },
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
    ],
  },
  async headers() {
    // Google's loader is only allowed when the optional metered provider is active.
    const googleMaps =
      process.env.NEXT_PUBLIC_MAP_PROVIDER?.trim().toLowerCase() === "google" &&
      Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim());
    const mapsScript = googleMaps ? " https://maps.googleapis.com https://maps.gstatic.com" : "";
    const scriptSrc =
      process.env.NODE_ENV === "development"
        ? `'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com${mapsScript}`
        : `'self' 'unsafe-inline' https://apis.google.com${mapsScript}`;
    // Firebase's signInWithPopup loads the gapi loader (apis.google.com) and a
    // hidden helper frame from the auth domain; Google's own consent screens run
    // in a top-level popup. Blocking any of these makes the SDK reject with the
    // opaque auth/internal-error.
    const firebaseAuthDomain = (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "")
      .trim()
      .replace(/^https?:\/\//, "")
      .replace(/\/+$/, "");
    const firebaseFrames = firebaseAuthDomain
      ? ` https://${firebaseAuthDomain} https://*.firebaseapp.com https://accounts.google.com https://*.googleusercontent.com`
      : " https://accounts.google.com";
    const csp = [
      "default-src 'self'",
      `script-src ${scriptSrc}`,
      "worker-src 'self' blob:",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "media-src 'self' blob: https:",
      "connect-src 'self' https: wss: ws:",
      `frame-src 'self'${firebaseFrames}${googleMaps ? " https://www.google.com https://maps.googleapis.com" : ""}`,
      "frame-ancestors 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "upgrade-insecure-requests",
    ].join("; ");

    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self), payment=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
    ];
  },
};

export default nextConfig;

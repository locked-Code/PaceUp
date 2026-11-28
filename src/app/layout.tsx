import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import type { CSSProperties } from "react";
import "./globals.css";
import { getCurrentUser } from "@/lib/auth/session";
import { getAccent } from "@/lib/accents";
import { cn } from "@/lib/utils";
import { Toaster } from "@/components/ui/toaster";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: {
    default: "PaceUp — Plan Smart. Move Forward.",
    template: "%s · PaceUp",
  },
  description:
    "PaceUp is an international project management and team collaboration platform. Plan phases and batches, assign tasks, approve work, track time and collaborate in real time.",
  applicationName: "PaceUp",
  icons: {
    icon: [{ url: "/favicon.png", sizes: "64x64", type: "image/png" }],
    apple: [{ url: "/brand/paceup-icon-180.png", sizes: "180x180" }],
  },
  openGraph: {
    title: "PaceUp — Plan Smart. Move Forward.",
    description:
      "International project management, task approvals, real-time collaboration and AI planning in one calm workspace.",
    siteName: "PaceUp",
    images: [{ url: "/brand/paceup-icon-512.png", width: 512, height: 512, alt: "PaceUp" }],
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "PaceUp — Plan Smart. Move Forward.",
    description: "Projects, tasks, approvals and collaboration for teams everywhere.",
    images: ["/brand/paceup-icon-512.png"],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#080b14" },
  ],
};

const VALID_THEMES = new Set(["light", "dark", "system"]);

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [user, cookieStore] = await Promise.all([getCurrentUser(), cookies()]);
  const cookieTheme = cookieStore.get("paceup_theme")?.value;
  const theme = user?.prefs.theme ?? (cookieTheme && VALID_THEMES.has(cookieTheme) ? cookieTheme : "system");
  const accentId = user?.prefs.accent ?? cookieStore.get("paceup_accent")?.value ?? "paceup";
  const accent = getAccent(accentId);
  const density = user?.prefs.density ?? cookieStore.get("paceup_density")?.value ?? "comfortable";
  const fontScale = user?.prefs.fontScale ?? Number(cookieStore.get("paceup_font_scale")?.value ?? 100);
  const reducedMotion =
    user?.prefs.reducedMotion ?? cookieStore.get("paceup_reduced_motion")?.value === "true";

  const themeClass = theme === "dark" ? "theme-dark" : theme === "light" ? "theme-light" : "theme-system";

  const style = {
    "--primary": accent.hsl,
    "--primary-foreground": accent.foreground,
    "--ring": accent.hsl,
    fontSize: `${Number.isFinite(fontScale) ? Math.min(115, Math.max(85, fontScale)) : 100}%`,
  } as CSSProperties;

  return (
    <html
      lang="en"
      className={cn(
        GeistSans.variable,
        GeistMono.variable,
        themeClass,
        reducedMotion && "reduce-motion",
        "scroll-smooth"
      )}
      data-density={density}
      style={style}
      suppressHydrationWarning
    >
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}

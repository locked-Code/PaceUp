import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import type { CSSProperties } from "react";
import type { ThemeMode } from "@/lib/types";
import "./globals.css";
import { getCurrentUser } from "@/lib/auth/session";
import { getAccent } from "@/lib/accents";
import { cn } from "@/lib/utils";
import { Toaster } from "@/components/ui/toaster";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { UserContextProvider } from "@/components/providers/user-context-provider";
import { GEO_COOKIE, parseGeoContext } from "@/lib/geo/context";
import { LOCALE_COOKIE, normalizeLocale } from "@/lib/i18n";
import { PwaRegister } from "@/components/app/pwa-register";
import { AppBootSplash } from "@/components/system/app-boot-splash";
import { NavigationLoader } from "@/components/system/navigation-loader";
import { JsonLd } from "@/components/seo/json-ld";
import {
  DEFAULT_KEYWORDS,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  organizationSchema,
  websiteSchema,
} from "@/lib/seo";

const googleVerification = process.env.GOOGLE_SITE_VERIFICATION?.trim();
const bingVerification = process.env.BING_SITE_VERIFICATION?.trim();

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — Plan Smart. Move Forward.`,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  keywords: DEFAULT_KEYWORDS,
  applicationName: SITE_NAME,
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: "productivity",
  appleWebApp: {
    capable: true,
    title: SITE_NAME,
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: "/favicon.png", sizes: "64x64", type: "image/png" }],
    apple: [{ url: "/brand/paceup-icon-180.png", sizes: "180x180" }],
  },
  openGraph: {
    title: `${SITE_NAME} — Plan Smart. Move Forward.`,
    description:
      "International project management, task approvals, real-time collaboration and AI planning in one calm workspace.",
    siteName: SITE_NAME,
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME} — Plan Smart. Move Forward.`,
    description: "Projects, tasks, approvals and collaboration for teams everywhere.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  ...(googleVerification || bingVerification
    ? {
        verification: {
          ...(googleVerification ? { google: googleVerification } : {}),
          ...(bingVerification ? { other: { "msvalidate.01": bingVerification } } : {}),
        },
      }
    : {}),
};


export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#080b14" },
  ],
};

const VALID_THEMES = new Set(["light", "dark", "midnight", "black", "graphite", "system"]);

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
  const passcodeScopes = user?.passcodeScopes?.length ? user.passcodeScopes : ["app"];
  const holdForPasscode = Boolean(user?.passcodeHash) && passcodeScopes.includes("app");
  const geoContext = parseGeoContext(cookieStore.get(GEO_COOKIE)?.value);
  const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE)?.value);

  const themeClass = `theme-${theme}`;

  const style = {
    "--primary": accent.hsl,
    "--primary-foreground": accent.foreground,
    "--ring": accent.hsl,
    fontSize: `${Number.isFinite(fontScale) ? Math.min(115, Math.max(85, fontScale)) : 100}%`,
  } as CSSProperties;

  return (
    <html
      lang={locale}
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
        <JsonLd data={[organizationSchema(), websiteSchema()]} />
        <ThemeProvider initialMode={theme as ThemeMode} initialAccent={accentId} authenticated={Boolean(user)}>
          <UserContextProvider initialGeo={geoContext}>
            {children}
            <Toaster />
            <PwaRegister />
            <AppBootSplash holdForUnlock={holdForPasscode} />
            <NavigationLoader />
          </UserContextProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

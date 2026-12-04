import type { Metadata } from "next";
import type { Plan } from "@/lib/types";
import { SUPPORT_EMAIL } from "@/lib/constants";

export const SITE_NAME = "PaceUp";
export const SITE_TAGLINE = "Plan Smart. Move Forward.";
export const SITE_DESCRIPTION =
  "PaceUp is project management with phases, tasks, review approvals, team chat, calendars and AI planning — built for freelancers, teams and organizations.";

const FALLBACK_SITE_URL = "http://localhost:3000";

function resolveSiteUrl(): string {
  const raw = process.env.APP_URL?.trim();
  if (raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.origin;
    } catch {
      // fall through to the local default
    }
  }
  return FALLBACK_SITE_URL;
}

export const SITE_URL = resolveSiteUrl();

const warned =
  (globalThis as { __paceupSeoWarned?: boolean }).__paceupSeoWarned ?? false;
if (!warned && process.env.NODE_ENV === "production" && /localhost|127\.0\.0\.1/.test(SITE_URL)) {
  (globalThis as { __paceupSeoWarned?: boolean }).__paceupSeoWarned = true;
  console.warn(
    "[seo] APP_URL is not set to the public origin. Canonical URLs, og:url, robots.txt and sitemap.xml will point at localhost. Set APP_URL before building for production."
  );
}

export function absoluteUrl(path = "/"): string {
  return new URL(path, `${SITE_URL}/`).toString();
}

export const DEFAULT_KEYWORDS = [
  "PaceUp",
  "project management",
  "team collaboration",
  "task management",
  "project planning software",
  "task approvals",
  "project calendar",
  "project portfolios",
  "team chat",
  "AI project planning",
  "freelancer project management",
  "organization workspace",
  "international teams",
];

export function openGraphImageUrl(): string {
  return absoluteUrl("/opengraph-image");
}

export interface PageSeoInput {
  title: string;
  description: string;
  path: string;
  type?: "website" | "article";
  keywords?: string[];
  noindex?: boolean;
  publishedTime?: string;
  modifiedTime?: string;
  imagePath?: string;
}

export function pageMetadata(input: PageSeoInput): Metadata {
  const type = input.type ?? "website";
  const ogTitle = input.title.includes(SITE_NAME) ? input.title : `${input.title} · ${SITE_NAME}`;
  const openGraph = {
    title: ogTitle,
    description: input.description,
    url: input.path,
    siteName: SITE_NAME,
    locale: "en_US",
    type: "website" as const,
    images: [
      {
        url: absoluteUrl(input.imagePath ?? "/opengraph-image"),
        width: 1200,
        height: 630,
        alt: ogTitle,
      },
    ],
    ...(type === "article"
      ? {
          type: "article" as const,
          publishedTime: input.publishedTime,
          modifiedTime: input.modifiedTime,
        }
      : {}),
  };

  return {
    title: input.title,
    description: input.description,
    ...(input.keywords?.length ? { keywords: input.keywords } : {}),
    alternates: { canonical: input.path },
    openGraph,
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: input.description,
      images: [absoluteUrl(input.imagePath ?? "/opengraph-image")],
    },
    ...(input.noindex ? { robots: { index: false, follow: false } } : {}),
  };
}

/* ------------------------------ JSON-LD ---------------------------------- */

const ORGANIZATION_ID = () => `${SITE_URL}/#organization`;
const WEBSITE_ID = () => `${SITE_URL}/#website`;

export function organizationSchema(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORGANIZATION_ID(),
    name: SITE_NAME,
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl("/brand/paceup-icon-512.png"),
      width: 512,
      height: 512,
    },
    email: SUPPORT_EMAIL,
    description: SITE_DESCRIPTION,
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: SUPPORT_EMAIL,
        availableLanguage: ["English"],
      },
    ],
  };
}

export function websiteSchema(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": WEBSITE_ID(),
    url: SITE_URL,
    name: SITE_NAME,
    description: SITE_DESCRIPTION,
    inLanguage: "en",
    publisher: { "@id": ORGANIZATION_ID() },
  };
}

function paidPlanOffers(plans: Plan[]): Record<string, unknown>[] {
  return plans
    .filter((plan) => plan.active && plan.priceMonthlyCents > 0)
    .sort((a, b) => a.priceMonthlyCents - b.priceMonthlyCents)
    .map((plan) => ({
      "@type": "Offer",
      name: plan.name,
      description: plan.description,
      price: (plan.priceMonthlyCents / 100).toFixed(2),
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      url: absoluteUrl(`/pricing#${plan.slug}`),
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: (plan.priceMonthlyCents / 100).toFixed(2),
        priceCurrency: "USD",
        unitCode: "MON",
        billingDuration: "P1M",
      },
    }));
}

export function softwareApplicationSchema(plans: Plan[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SITE_NAME,
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Project management",
    operatingSystem: "Web",
    url: SITE_URL,
    description: SITE_DESCRIPTION,
    inLanguage: "en",
    publisher: { "@id": ORGANIZATION_ID() },
    offers: paidPlanOffers(plans),
  };
}

export function pricingProductSchema(plans: Plan[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${SITE_NAME} subscriptions`,
    description:
      "PaceUp plans from a free tier with a 7-day trial to Pro, Premium, Max, Organization, Institution and Supervision, billed monthly or annually in US dollars.",
    brand: { "@type": "Brand", name: SITE_NAME },
    url: absoluteUrl("/pricing"),
    offers: paidPlanOffers(plans),
  };
}

export interface FaqItem {
  q: string;
  a: string;
}

export function faqSchema(items: FaqItem[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

export interface Crumb {
  name: string;
  path: string;
}

export function breadcrumbSchema(crumbs: Crumb[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

export function techArticleSchema(input: {
  title: string;
  description: string;
  path: string;
}): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: input.title,
    description: input.description,
    url: absoluteUrl(input.path),
    mainEntityOfPage: absoluteUrl(input.path),
    inLanguage: "en",
    author: { "@id": ORGANIZATION_ID() },
    publisher: { "@id": ORGANIZATION_ID() },
  };
}

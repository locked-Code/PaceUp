import type { MetadataRoute } from "next";
import { DOC_SECTIONS } from "@/lib/docs";
import { LEGAL_DOCS } from "@/components/marketing/legal-document";
import { SITE_URL } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  const core: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/pricing`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/docs`, lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE_URL}/about`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/contact`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/legal`, lastModified, changeFrequency: "yearly", priority: 0.4 },
  ];

  const docs: MetadataRoute.Sitemap = DOC_SECTIONS.map((section) => ({
    url: `${SITE_URL}/docs/${section.slug}`,
    lastModified,
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  const legal: MetadataRoute.Sitemap = Object.keys(LEGAL_DOCS).map((slug) => ({
    url: `${SITE_URL}/legal/${slug}`,
    lastModified,
    changeFrequency: "yearly",
    priority: 0.3,
  }));

  return [...core, ...docs, ...legal];
}

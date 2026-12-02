import { DOC_SECTIONS } from "@/lib/docs";

export interface PublicSearchEntry {
  label: string;
  hint?: string;
  href: string;
  group: "Pages" | "Guides" | "Legal";
}

/**
 * Public search index. It contains only marketing pages, documentation titles
 * and legal pages — never console data, member names, projects or files.
 */
export function buildPublicIndex(): PublicSearchEntry[] {
  const pages: PublicSearchEntry[] = [
    { label: "Home", hint: "Product overview", href: "/", group: "Pages" },
    { label: "How it works", href: "/#how", group: "Pages" },
    { label: "Features", href: "/#features", group: "Pages" },
    { label: "AI assistance", href: "/#ai", group: "Pages" },
    { label: "Pricing", href: "/pricing", group: "Pages" },
    { label: "About", href: "/about", group: "Pages" },
    { label: "Contact", href: "/contact", group: "Pages" },
    { label: "FAQ", href: "/#faq", group: "Pages" },
    { label: "Log in", href: "/login", group: "Pages" },
    { label: "Create an account", href: "/register", group: "Pages" },
    { label: "Documentation", href: "/docs", group: "Guides" },
    { label: "All legal pages", href: "/legal", group: "Legal" },
  ];
  const guides: PublicSearchEntry[] = DOC_SECTIONS.map((section) => ({
    label: section.title,
    hint: section.summary,
    href: `/docs/${section.slug}`,
    group: "Guides",
  }));
  const legal: PublicSearchEntry[] = [
    { slug: "privacy", label: "Privacy notice" },
    { slug: "terms", label: "Terms of service" },
    { slug: "security", label: "Security practices" },
    { slug: "refunds", label: "Refund policy" },
  ].map(({ slug, label }) => ({
    label,
    hint: "Legal & policies",
    href: `/legal/${slug}`,
    group: "Legal" as const,
  }));
  return [...pages, ...guides, ...legal];
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { DOC_SECTIONS, docBySlug } from "@/lib/docs";
import { DocsVideos } from "@/components/docs/docs-videos";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbSchema, pageMetadata, techArticleSchema } from "@/lib/seo";

export function generateStaticParams() {
  return DOC_SECTIONS.map((section) => ({ slug: section.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const section = docBySlug(slug);
  if (!section) return { title: "Documentation" };
  return pageMetadata({
    title: section.title,
    description: section.summary,
    path: `/docs/${section.slug}`,
    type: "article",
    keywords: [section.title, "PaceUp documentation", "PaceUp guide"],
    imagePath: `/docs/${section.slug}/opengraph-image`,
  });
}

export default async function DocPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const section = docBySlug(slug);
  if (!section) notFound();
  const index = DOC_SECTIONS.findIndex((item) => item.slug === section.slug);
  const previous = DOC_SECTIONS[index - 1];
  const next = DOC_SECTIONS[index + 1];
  const path = `/docs/${section.slug}`;

  return (
    <article className="max-w-3xl space-y-7">
      <JsonLd
        data={[
          techArticleSchema({ title: section.title, description: section.summary, path }),
          breadcrumbSchema([
            { name: "PaceUp", path: "/" },
            { name: "Documentation", path: "/docs" },
            { name: section.title, path },
          ]),
        ]}
      />
      <div>
        <p className="label-caps">Documentation</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">{section.title}</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">{section.summary}</p>
      </div>

      {section.blocks.some((block) => block.heading) && (
        <nav aria-label="On this page" className="rounded-[6px] border border-border bg-muted/20 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">On this page</p>
          <ul className="mt-2 space-y-1">
            {section.blocks
              .filter((block) => block.heading)
              .map((block) => (
                <li key={block.heading}>
                  <a href={`#${anchorId(block.heading!)}`} className="text-[12px] text-primary hover:underline">
                    {block.heading}
                  </a>
                </li>
              ))}
          </ul>
        </nav>
      )}

      <div className="space-y-7">
        {section.blocks.map((block, blockIndex) => (
          <section key={blockIndex} id={block.heading ? anchorId(block.heading) : undefined} className="scroll-mt-24">
            {block.heading && <h2 className="text-[16px] font-semibold tracking-tight">{block.heading}</h2>}
            {block.paragraphs?.map((paragraph) => (
              <p key={paragraph} className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
                {paragraph}
              </p>
            ))}
            {block.bullets && (
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-muted-foreground">
                {block.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            )}
            {block.note && (
              <p className="mt-3 rounded-[6px] border border-border bg-muted/30 p-3 text-[12px] text-muted-foreground">
                {block.note}
              </p>
            )}
          </section>
        ))}
      </div>

      {section.slug === "videos" && <DocsVideos />}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-[12px]">
        {previous ? (
          <Link href={`/docs/${previous.slug}`} className="inline-flex items-center gap-1 font-medium text-primary">
            <ArrowLeft className="size-3.5" /> {previous.title}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`/docs/${next.slug}`} className="inline-flex items-center gap-1 font-medium text-primary">
            {next.title} <ArrowRight className="size-3.5" />
          </Link>
        ) : (
          <Link href="/register" className="font-medium text-primary">
            Create an account
          </Link>
        )}
      </div>
    </article>
  );
}

function anchorId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
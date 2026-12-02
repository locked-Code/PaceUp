import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CreditCard, FolderKanban, Users } from "lucide-react";
import { DOC_SECTIONS } from "@/lib/docs";
import { DocsVideos } from "@/components/docs/docs-videos";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Documentation",
  description:
    "How to use PaceUp: projects, tasks and approvals, invitations, billing, payments, organizations, questionnaires, search, currency and policies.",
  path: "/docs",
  keywords: [
    "PaceUp documentation",
    "how to use PaceUp",
    "project management guide",
    "task approvals guide",
  ],
});

export default function DocsIndexPage() {
  return (
    <article className="space-y-8">
      <div>
        <p className="label-caps">Documentation</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">How PaceUp works</h1>
        <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-muted-foreground">
          Everything a member, project manager or organization owner needs: planning, invitations, review rules,
          payments, refunds, storage and policies. Deployment and developer material is intentionally not included here.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { href: "/docs/getting-started", icon: Users, title: "Start here", body: "Account, passcode and trial." },
          { href: "/docs/projects", icon: FolderKanban, title: "Run work", body: "Phases, tasks, reviews." },
          { href: "/docs/billing", icon: CreditCard, title: "Pay correctly", body: "Plans, fees and refunds." },
        ].map((card) => (
          <Link key={card.href} href={card.href} className="rounded-lg border border-border bg-card p-4 hover:shadow-card">
            <card.icon className="size-4 text-primary" />
            <p className="mt-2 text-[13px] font-semibold">{card.title}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{card.body}</p>
          </Link>
        ))}
      </div>

      <section>
        <h2 className="text-[18px] font-semibold tracking-tight">Watch the platform</h2>
        <DocsVideos />
      </section>

      <section>
        <h2 className="text-[18px] font-semibold tracking-tight">All sections</h2>
        <div className="mt-3 divide-y divide-border rounded-lg border border-border bg-card">
          {DOC_SECTIONS.map((section) => (
            <Link key={section.slug} href={`/docs/${section.slug}`} className="flex items-center justify-between gap-4 p-4 hover:bg-muted/40">
              <div>
                <p className="text-[13px] font-semibold">{section.title}</p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">{section.summary}</p>
              </div>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          ))}
        </div>
      </section>
    </article>
  );
}
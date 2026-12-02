import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, BookOpen } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { DOC_SECTIONS } from "@/lib/docs";
import { DocNav } from "@/components/docs/doc-nav";

export const metadata: Metadata = {
  description: "How to use PaceUp: projects, invitations, billing, payments, organizations, questionnaires and policies.",
};

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo href="/" size={26} />
            <span className="hidden items-center gap-1.5 rounded-full border border-border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground sm:inline-flex">
              <BookOpen className="size-3" /> Documentation
            </span>
          </div>
          <div className="flex items-center gap-3 text-[12px]">
            <Link href="/app" className="font-medium text-primary hover:underline">
              Open app
            </Link>
            <Link href="/" className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-3.5" /> Home
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-6xl gap-8 px-4 py-8 sm:px-6">
        <aside className="hidden w-56 shrink-0 lg:block">
          <DocNav sections={DOC_SECTIONS} />
        </aside>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileText, Lock, Scale } from "lucide-react";

export const metadata: Metadata = {
  title: "Legal",
  description: "PaceUp privacy notice, terms of service and security overview.",
};

const DOCS = [
  {
    href: "/legal/privacy",
    icon: Lock,
    title: "Privacy notice",
    body: "What we collect, why, how long we keep it, the processors involved and the choices you have.",
  },
  {
    href: "/legal/terms",
    icon: Scale,
    title: "Terms of service",
    body: "Account responsibilities, acceptable use, subscriptions, storage billing, AI use and liability.",
  },
  {
    href: "/legal/security",
    icon: FileText,
    title: "Security",
    body: "Authentication, authorization, payments, uploads, secrets management and honest limitations.",
  },
];

export default function LegalIndexPage() {
  return (
    <div className="section-shell py-16">
      <p className="label-caps">Legal</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">How PaceUp operates</h1>
      <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-muted-foreground">
        Plain-language documents about privacy, terms and security. They describe the platform as built and are
        updated as the product changes.
      </p>
      <div className="mt-8 grid gap-3 md:grid-cols-3">
        {DOCS.map((doc) => (
          <Link
            key={doc.href}
            href={doc.href}
            className="group rounded-lg border border-border bg-card p-5 transition-shadow hover:shadow-card"
          >
            <doc.icon className="size-5 text-primary" />
            <p className="mt-3 text-[14px] font-semibold">{doc.title}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{doc.body}</p>
            <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-medium text-primary">
              Read <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LEGAL_DOCS, isLegalSlug, legalMetadata, LegalDocumentPage } from "@/components/marketing/legal-document";

export function generateStaticParams() {
  return Object.keys(LEGAL_DOCS).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return isLegalSlug(slug) ? legalMetadata(slug) : { title: "Legal" };
}

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isLegalSlug(slug)) notFound();
  return <LegalDocumentPage slug={slug} />;
}

import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Compass, Layers, ShieldCheck } from "lucide-react";
import { getSitePageText } from "@/server/services/cms";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "About",
  description:
    "Why PaceUp exists, how it is built, and what it promises about your data, payments and privacy. Project management with server-verified approvals and honest billing.",
  path: "/about",
  keywords: ["about PaceUp", "project management company", "honest billing", "privacy"],
});

const PILLARS = [
  {
    icon: Layers,
    title: "Structure without bureaucracy",
    body: "Phase → batch → task, with renameable levels for your methodology. One hierarchy, no fourth level to argue about.",
  },
  {
    icon: CheckCircle2,
    title: "Progress you can prove",
    body: "Tasks are complete only after an authorized reviewer approves them. Progress charts are built from approved work, not optimistic checkboxes.",
  },
  {
    icon: ShieldCheck,
    title: "Money and access that stay honest",
    body: "Payments activate from verified webhooks only. Roles and paid features are enforced on the server. Privileged actions are written to an audit log.",
  },
  {
    icon: Compass,
    title: "Built for every time zone",
    body: "Profiles carry country and time zone, projects keep their own time zone, and dates are validated against parent ranges.",
  },
];

export default async function AboutPage() {
  const content = await getSitePageText("about");
  const intro =
    content["About PaceUp"] ??
    "PaceUp is a project management workspace built for teams that need structure without bureaucracy. Plan in phases and batches, assign clear ownership, review work properly and see what is actually moving.";

  return (
    <div className="section-shell space-y-12 py-14">
      <PageHeader
        eyebrow="About"
        title="Calm structure for work that has to ship"
        description={intro}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        {PILLARS.map((pillar) => (
          <Card key={pillar.title}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <pillar.icon className="size-4 text-primary" /> {pillar.title}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-[13px] leading-relaxed text-muted-foreground">{pillar.body}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="rounded-lg border border-border bg-card p-6">
        <h2 className="text-[18px] font-semibold tracking-tight">What we do not do</h2>
        <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-muted-foreground">
          <li>• We never claim a payment succeeded because a browser showed a success page.</li>
          <li>• We never sell your project data or train models on it.</li>
          <li>• We never suspend or penalize a member from an AI assessment automatically.</li>
          <li>• We never charge silent overages for storage.</li>
        </ul>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/register">Start your 7-day trial</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/docs">Read the documentation</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href="/legal">Policies</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
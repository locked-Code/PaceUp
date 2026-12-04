import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Info, Lock, Minus, ShieldCheck, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Faq } from "@/components/marketing/faq";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { Money } from "@/components/currency/money";
import { getPublicPricing } from "@/server/site";
import { getCurrentUser } from "@/lib/auth/session";
import { JsonLd } from "@/components/seo/json-ld";
import { pageMetadata, pricingProductSchema } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Pricing",
  description:
    "PaceUp plans and optional storage add-ons. Start with a 7-day trial, then choose Pro, Premium, Max or Organization. Monthly or annual, always billed in USD.",
  path: "/pricing",
  keywords: [
    "PaceUp pricing",
    "project management pricing",
    "small team project software",
    "project management free trial",
    "storage add-on",
  ],
});

const ENTITLEMENT_ROWS: { key: keyof import("@/lib/types").PlanEntitlements; label: string }[] = [
  { key: "portfolio", label: "Automatic portfolio & share links" },
  { key: "methodologies", label: "All five methodologies, switchable" },
  { key: "qrJoin", label: "QR-code join with project logo" },
  { key: "polls", label: "Polls and structured feedback" },
  { key: "gantt", label: "Gantt / timeline planning" },
  { key: "advancedAnalytics", label: "Advanced analytics & insights" },
  { key: "subteams", label: "Sub-teams (nesting up to 3 levels)" },
  { key: "assistants", label: "Time-bound assistant delegation" },
  { key: "orgChart", label: "Team org-chart view" },
  { key: "canvas", label: "Collaborative planning canvas" },
  { key: "institution", label: "Institution console (levels & departments)" },
  { key: "cohorts", label: "Cohorts, classes and bulk enrolment" },
  { key: "bulkInvites", label: "Bulk email + QR invites with OTP" },
  { key: "autoGroup", label: "Random group generation with team leads" },
  { key: "badgeLocks", label: "Time-locked badges and milestones" },
  { key: "supervision", label: "Supervision milestones and review" },
  { key: "financeDashboard", label: "Owner finance dashboard (spend, revenue, profit)" },
  { key: "customBranding", label: "Custom branding" },
  { key: "prioritySupport", label: "Priority support" },
  { key: "adsFree", label: "No sponsor cards / ads" },
];

export default async function PricingPage() {
  const [{ plans, packages }, user] = await Promise.all([getPublicPricing(), getCurrentUser()]);
  const orderedPlans = [...plans].sort((a, b) => a.order - b.order);
  const storagePackages = packages.filter((p) => p.slug !== "free");

  return (
    <div className="pb-20">
      <JsonLd data={pricingProductSchema(plans)} />
      <section className="border-b border-border bg-muted/20">
        <div className="section-shell py-14 text-center">
          <Badge variant="outline" className="bg-card">
            Transparent pricing
          </Badge>
          <h1 className="mx-auto mt-4 max-w-2xl text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
            Plans that scale with the work
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-pretty text-[15px] leading-relaxed text-muted-foreground">
            A free plan to start, a premium plan for growing teams, and independent storage packages for media.
            Prices are set in USD and configured in the platform admin — never hardcoded. The currency selector
            converts them for reading at the latest live rate; checkout always charges in USD.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Check className="size-3.5 text-primary" /> Cancel anytime
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="size-3.5 text-primary" /> Monthly or annual
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="size-3.5 text-primary" /> Server-verified entitlements
            </span>
          </div>
        </div>
      </section>

      <div className="section-shell py-12">
        <PricingCards plans={plans} packages={packages} user={user} />
      </div>

      <section className="section-shell pb-14">
        <h2 className="text-xl font-semibold tracking-tight">Every plan, side by side</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Standard, organization, institution and supervision plans. Prices come from the platform pricing manager,
          never hardcoded.</p>
        <div className="mt-4 overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full min-w-[860px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3 font-medium">Feature</th>
                {orderedPlans.map((plan) => (
                  <th key={plan.id} className="px-3 py-3 font-medium">
                    {plan.name}
                    <span className="ml-1 normal-case text-muted-foreground">
                      {plan.priceMonthlyCents === 0 ? "free" : <><Money cents={plan.priceMonthlyCents} />/mo</>}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr>
                <td className="px-4 py-3 text-muted-foreground">Projects</td>
                {orderedPlans.map((plan) => (
                  <td key={plan.id} className="px-3 py-3">{plan.limits.projects.toLocaleString()}</td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 text-muted-foreground">Members per project</td>
                {orderedPlans.map((plan) => (
                  <td key={plan.id} className="px-3 py-3">{plan.limits.membersPerProject.toLocaleString()}</td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 text-muted-foreground">Tasks per project</td>
                {orderedPlans.map((plan) => (
                  <td key={plan.id} className="px-3 py-3">{plan.limits.tasksPerProject.toLocaleString()}</td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 text-muted-foreground">Sub-teams per project</td>
                {orderedPlans.map((plan) => (
                  <td key={plan.id} className="px-3 py-3">{plan.limits.teamsPerProject.toLocaleString()}</td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 text-muted-foreground">AI assists per month</td>
                {orderedPlans.map((plan) => (
                  <td key={plan.id} className="px-3 py-3">{plan.limits.aiRequestsPerMonth.toLocaleString()}</td>
                ))}
              </tr>
              <tr>
                <td className="px-4 py-3 text-muted-foreground">Media storage included</td>
                {orderedPlans.map((plan) => (
                  <td key={plan.id} className="px-3 py-3">{plan.limits.storageMb.toLocaleString()} MB</td>
                ))}
              </tr>
              {ENTITLEMENT_ROWS.map((row) => (
                <tr key={row.key}>
                  <td className="px-4 py-3 text-muted-foreground">{row.label}</td>
                  {orderedPlans.map((plan) => (
                    <td key={plan.id} className="px-3 py-3">
                      {plan.entitlements[row.key] ? (
                        <Check className="size-4 text-emerald-600" />
                      ) : (
                        <Minus className="size-4 text-muted-foreground/50" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="border-y border-border bg-muted/20 py-14">
        <div className="section-shell grid gap-8 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Storage, priced honestly</h2>
            <p className="mt-3 max-w-md text-[14px] leading-relaxed text-muted-foreground">
              Your plan includes its own storage allowance: the Free plan includes 20 MB, Pro 100 MB, Premium
              1 GB and Max 10 GB. Optional add-on packages increase capacity, and each price is derived from
              provider costs plus a configurable target margin — not guessed.
            </p>
            <p className="mt-3 max-w-md text-[14px] leading-relaxed text-muted-foreground">
              The Notebook editor is an optional feature add-on at $9/month. It includes rich-text notes, image and
              table support, Word/PDF export, live dictation and AI drafting. Organization owners can add it once for
              everyone inside the organization; add-on prices are managed by the platform admin.
            </p>
            <ul className="mt-5 space-y-2">
              {[
                "Selling price = cost ÷ (1 − target margin − payment fees)",
                "Costs include cloud file storage, delivery and Firestore reads/writes",
                "Firestore storage, reads, writes and indexes are included",
                "Hosting, backups, payment fees, FX, tax and overhead are allocated",
              ].map((item) => (
                <li key={item} className="flex gap-2 text-[12px] text-foreground/85">
                  <Info className="mt-0.5 size-3.5 shrink-0 text-primary" /> {item}
                </li>
              ))}
            </ul>
            <div className="mt-5 flex items-start gap-2 rounded-[4px] border border-border bg-card p-3 text-[11px] leading-relaxed text-muted-foreground">
              <Lock className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Capacity is checked on the server before every upload. At 100% usage new uploads are blocked until
                you upgrade, purchase additional capacity, or delete files — never silently charged.
              </span>
            </div>
          </div>
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="grid grid-cols-[1.2fr_0.8fr_0.8fr] gap-2 border-b border-border bg-muted/40 px-4 py-2.5 text-[11px] font-medium text-muted-foreground">
              <span>Package</span>
              <span>Capacity</span>
              <span className="text-right">Monthly</span>
            </div>
            <div className="divide-y divide-border">
              {storagePackages.map((pkg) => (
                <div key={pkg.id} className="grid grid-cols-[1.2fr_0.8fr_0.8fr] items-center gap-2 px-4 py-3 text-[13px]">
                  <span>
                    <span className="font-medium">{pkg.name}</span>
                    {pkg.description && (
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">{pkg.description}</span>
                    )}
                  </span>
                  <span className="text-muted-foreground">
                    {pkg.capacityMb >= 1024 ? `${(pkg.capacityMb / 1024).toFixed(pkg.capacityMb % 1024 === 0 ? 0 : 1)} GB` : `${pkg.capacityMb} MB`}
                  </span>
                  <span className="text-right font-medium"><Money cents={pkg.monthlyPriceCents} /></span>
                </div>
              ))}
            </div>
            <div className="border-t border-border px-4 py-3 text-[11px] text-muted-foreground">
              Annual storage billing is available at a discount where the payment provider supports recurring
              authorization. One-off additional capacity can be purchased separately.
            </div>
          </div>
        </div>
      </section>

      <section className="section-shell grid gap-4 py-14 md:grid-cols-3">
        {[
          {
            icon: Wallet,
            title: "Method-first checkout",
            body: "Choose card, mobile money, bank transfer or USSD before paying. The processing fee is calculated from your chosen method, shown separately, and added on top so PaceUp still receives the plan amount. Flutterwave is the only payment provider.",
          },
          {
            icon: ShieldCheck,
            title: "Entitlements from verified events only",
            body: "Plans and storage activate from signature-verified, idempotent webhook events. Displaying a success page never grants access by itself. Failed payments, refunds and expiry are reconciled on the server.",
          },
          {
            icon: Info,
            title: "No invented numbers",
            body: "Prices, provider fees and cost assumptions are visible in the admin pricing manager and update when provider rates change. We do not publish fabricated provider prices, customer counts or revenue figures.",
          },
        ].map((card) => (
          <div key={card.title} className="rounded-lg border border-border bg-card p-5">
            <card.icon className="size-4 text-primary" />
            <p className="mt-2 text-[13px] font-semibold">{card.title}</p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">{card.body}</p>
          </div>
        ))}
      </section>

      <section className="section-shell pb-16">
        <div className="grid gap-8 lg:grid-cols-[0.7fr_1.3fr]">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Pricing questions</h2>
            <p className="mt-2 text-[13px] text-muted-foreground">
              Cannot find your answer?{" "}
              <Link href="/contact" className="font-medium text-primary underline underline-offset-4">
                Contact us
              </Link>
              .
            </p>
          </div>
          <Faq />
        </div>
        <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-xl border border-border bg-card p-6 sm:flex-row">
          <div>
            <p className="text-[15px] font-semibold">Start on Free — upgrade when you need more</p>
            <p className="text-[12px] text-muted-foreground">No credit card required. Plans and storage can change later.</p>
          </div>
          <Button asChild>
            <Link href={user ? "/app" : "/register"}>
              {user ? "Open console" : "Create free account"} <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}

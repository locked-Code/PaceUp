"use client";

import Link from "next/link";
import { Check, HardDrive, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/currency/money";
import type { Plan, StoragePackage } from "@/lib/types";

function formatCapacity(mb: number): string {
  if (mb >= 1024) {
    const gb = mb / 1024;
    return `${gb % 1 === 0 ? gb.toFixed(0) : gb.toFixed(1)} GB`;
  }
  return `${mb} MB`;
}

export function PricingCards({
  plans,
  packages,
  user,
  compact = false,
}: {
  plans: Plan[];
  packages: StoragePackage[];
  user?: { name: string } | null;
  compact?: boolean;
}) {
  const sortedPlans = [...plans].sort((a, b) => a.order - b.order);
  const sortedPackages = [...packages].filter((p) => p.active && p.slug !== "free").sort((a, b) => a.order - b.order);
  const billingHref = user ? "/app/billing" : "/register";
  const storageHref = user ? "/app/storage" : "/register";

  return (
    <div className="space-y-12">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sortedPlans.map((plan) => (
          <Card
            key={plan.id}
            className={
              plan.isPremium
                ? "relative overflow-hidden border-primary/30 p-0 shadow-brand/10"
                : "relative overflow-hidden p-0"
            }
          >
            {plan.isPremium && (
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-primary to-violet-500" />
            )}
            <div className="p-6 md:p-7">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-semibold tracking-tight">{plan.name}</h3>
                    {plan.slug === "premium" && <Badge>Most popular</Badge>}
                  </div>
                  <p className="mt-1 max-w-sm text-[13px] text-muted-foreground">{plan.description}</p>
                </div>
                {plan.slug === "premium" && <Sparkles className="size-5 text-primary" />}
              </div>

              <div className="mt-6 flex items-baseline gap-1.5">
                <span className="text-4xl font-semibold tracking-tight">
                  {plan.priceMonthlyCents === 0 ? "Free" : <Money cents={plan.priceMonthlyCents} />}
                </span>
                {plan.priceMonthlyCents > 0 && <span className="text-sm text-muted-foreground">/ month</span>}
              </div>
              {plan.priceAnnualCents > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  or <Money cents={plan.priceAnnualCents} /> / year — billed annually,{" "}
                  {Math.round((1 - plan.priceAnnualCents / (plan.priceMonthlyCents * 12)) * 100)}% saved
                </p>
              )}

              <Button asChild className="mt-5 w-full" variant={plan.isPremium ? "default" : "outline"}>
                <Link href={billingHref}>{plan.priceMonthlyCents === 0 ? "Start free" : "Choose " + plan.name}</Link>
              </Button>

              <ul className="mt-6 space-y-2.5">
                {plan.features.slice(0, compact ? 5 : 12).map((feature) => (
                  <li key={feature} className="flex gap-2.5 text-[13px] text-foreground/85">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                    <span>{feature}</span>
                    {/* <b>All stuff</b> */}
                  </li>
                ))}
              </ul>
            </div>
            <div className="border-t border-border bg-muted/25 px-6 py-3 text-xs text-muted-foreground md:px-7">
              {plan.limits.projects.toLocaleString()} projects · {plan.limits.membersPerProject} members/project ·{" "}
              {plan.limits.aiRequestsPerMonth.toLocaleString()} AI assists/mo · {formatCapacity(plan.limits.storageMb)}{" "}
              media storage
            </div>
          </Card>
        ))}
      </div>

      <div>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <HardDrive className="size-4 text-primary" />
              <h3 className="text-lg font-semibold tracking-tight">Storage packages</h3>
            </div>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Storage is billed independently from your platform plan. Pay for the media capacity you actually use.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href={storageHref}>Manage storage</Link>
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {sortedPackages.map((pkg) => (
            <div key={pkg.id} className="rounded-lg border border-border bg-card p-4 shadow-card">
              <p className="text-sm font-semibold">{pkg.name}</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight">{formatCapacity(pkg.capacityMb)}</p>
              <p className="mt-2 text-[13px] text-muted-foreground">
                <Money cents={pkg.monthlyPriceCents} /> / mo
              </p>
              <p className="text-[11px] text-muted-foreground">
                <Money cents={pkg.annualPriceCents} /> / year
              </p>
              <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
                {pkg.features.slice(0, 3).map((f) => (
                  <li key={f} className="text-[11px] leading-snug text-muted-foreground">
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          The Free plan includes 20 MB of storage; paid plans include 100 MB to 10 GB. Amounts are shown in your selected
          display currency at live rates and charged in USD at checkout; storage upgrades activate only after
          server-verified payment.
        </p>
      </div>
    </div>
  );
}

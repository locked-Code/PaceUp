"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, CreditCard, HardDrive, Sparkles, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import type { BillingData } from "@/server/services/billing";
import type { BillingInterval, Payment } from "@/lib/types";
import { formatBytes, formatDate, formatMoney, timeAgo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/controls";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Stat } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import {
  cancelSubscriptionAction,
  confirmSandboxPaymentAction,
  resumeSubscriptionAction,
  startStorageCheckoutAction,
  startSubscriptionCheckoutAction,
} from "@/server/actions/billing";

const PAYMENT_STATUS: Record<Payment["status"], { label: string; variant: "success" | "warning" | "destructive" | "muted" | "info" }> = {
  pending: { label: "Pending", variant: "warning" },
  succeeded: { label: "Succeeded", variant: "success" },
  failed: { label: "Failed", variant: "destructive" },
  refunded: { label: "Refunded", variant: "muted" },
};

function capacityLabel(mb: number) {
  return mb >= 1024 ? `${(mb / 1024).toLocaleString(undefined, { maximumFractionDigits: 0 })} GB` : `${mb} MB`;
}

export function BillingView({ data, sandboxPayment }: { data: BillingData; sandboxPayment?: Payment | null }) {
  const router = useRouter();
  const [interval, setInterval] = React.useState<BillingInterval>("monthly");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = React.useState(false);

  const unconfigured = data.provider.mode === "unconfigured";
  const storagePct = Math.min(100, data.storage.percent);
  const aiPct = data.aiLimit > 0 ? Math.min(100, Math.round((data.aiUsed / data.aiLimit) * 100)) : 0;

  async function checkout(kind: "subscription" | "storage", targetId: string) {
    setBusy(`${kind}-${targetId}`);
    const result =
      kind === "subscription"
        ? await startSubscriptionCheckoutAction(targetId, interval)
        : await startStorageCheckoutAction(targetId, interval);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    const url = result.data?.checkoutUrl;
    if (!url) {
      toast.error("The provider did not return a checkout link.");
      return;
    }
    if (url.startsWith("/")) router.push(url);
    else window.location.assign(url);
  }

  async function manageSubscription(resume: boolean) {
    setBusy("manage");
    const result = resume ? await resumeSubscriptionAction() : await cancelSubscriptionAction();
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success(result.message);
      setCancelOpen(false);
      router.refresh();
    }
  }

  async function confirmSandbox() {
    if (!sandboxPayment) return;
    setBusy("sandbox");
    const result = await confirmSandboxPaymentAction(sandboxPayment.id);
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success(result.message);
      router.refresh();
    }
  }

  const subscription = data.subscription;

  return (
    <div className="space-y-5">
      <Alert variant={unconfigured ? "warning" : data.provider.mode === "demo" ? "info" : "info"}>
        {unconfigured ? <TriangleAlert /> : <BadgeCheck />}
        <div>
          <p className="font-medium">{data.provider.label}</p>
          <p className="text-[12px]">{data.provider.note}</p>
        </div>
      </Alert>

      {sandboxPayment && sandboxPayment.status === "pending" && (
        <Card className="border-amber-500/40">
          <CardHeader>
            <CardTitle className="text-[13px]">Sandbox checkout (development only)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-[12px] text-muted-foreground">
              This page simulates the provider’s hosted checkout. Confirming runs the same server activation pipeline a
              verified webhook would — nothing is activated from a browser success screen alone. Disabled in production.
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <span className="font-medium">{formatMoney(sandboxPayment.amountCents, sandboxPayment.currency)}</span>
              <Badge variant="outline">{sandboxPayment.kind}</Badge>
              <Button onClick={confirmSandbox} loading={busy === "sandbox"} disabled={data.provider.mode !== "demo"}>
                Confirm sandbox payment
              </Button>
              <Button variant="ghost" asChild>
                <Link href="/app/billing">Cancel</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Current plan"
          value={data.plan.name}
          hint={
            subscription
              ? `${subscription.interval} · renews ${formatDate(subscription.currentPeriodEnd, "MMM d, yyyy")}`
              : "Free forever"
          }
          icon={<Sparkles className="size-4" />}
        />
        <Stat
          label="AI requests"
          value={`${data.aiUsed} / ${data.aiLimit}`}
          hint="This calendar month"
          icon={<Sparkles className="size-4" />}
        />
        <Stat
          label="Storage"
          value={`${storagePct}%`}
          hint={`${formatBytes(data.storage.usedBytes)} of ${formatBytes(data.storage.capacityBytes)}`}
          icon={<HardDrive className="size-4" />}
          tone={storagePct >= 90 ? "danger" : storagePct >= 80 ? "warning" : "default"}
        />
      </div>

      {storagePct >= 80 && (
        <Alert variant={storagePct >= 100 ? "destructive" : "warning"}>
          <TriangleAlert />
          <span>
            You have used {storagePct}% of your storage.{" "}
            {storagePct >= 100 ? "Uploads are blocked until you free space or upgrade." : "Upgrade soon to avoid blocked uploads."}
          </span>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-1.5 p-4">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-muted-foreground">AI quota</span>
              <span className="tabular-nums">{aiPct}%</span>
            </div>
            <Progress value={aiPct} />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-1.5 p-4">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-muted-foreground">Storage</span>
              <span className="tabular-nums">{storagePct}%</span>
            </div>
            <Progress value={storagePct} />
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">Plans</h2>
        <div className="flex rounded-[4px] border border-border bg-card p-0.5">
          {(["monthly", "annual"] as BillingInterval[]).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setInterval(value)}
              className={cn(
                "h-7 rounded-[3px] px-2.5 text-[11px] font-medium capitalize",
                interval === value ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
              aria-pressed={interval === value}
            >
              {value}
              {value === "annual" && <span className="ml-1 text-[9px] text-emerald-600 dark:text-emerald-400">save 20%</span>}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {data.plans.map((plan) => {
          const isCurrent = plan.slug === data.plan.slug;
          const price = interval === "annual" ? plan.priceAnnualCents : plan.priceMonthlyCents;
          return (
            <Card key={plan.id} className={cn(plan.isPremium && "border-primary/40", isCurrent && "ring-1 ring-primary/30")}>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-[14px]">
                  {plan.name}
                  {isCurrent && <Badge variant="default">Current</Badge>}
                  {plan.isPremium && <Badge variant="violet">Premium</Badge>}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-[12px] text-muted-foreground">{plan.description}</p>
                <div>
                  <span className="text-2xl font-semibold tracking-tight">{price === 0 ? "Free" : formatMoney(price, plan.currency)}</span>
                  {price > 0 && <span className="ml-1 text-[11px] text-muted-foreground">/ {interval === "annual" ? "year" : "month"}</span>}
                </div>
                <ul className="space-y-1 text-[12px] text-muted-foreground">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex gap-1.5">
                      <BadgeCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
                      {feature}
                    </li>
                  ))}
                </ul>
                {plan.isPremium && !isCurrent && (
                  <Button
                    className="w-full"
                    onClick={() => checkout("subscription", plan.id)}
                    loading={busy === `subscription-${plan.id}`}
                    disabled={unconfigured}
                  >
                    <CreditCard /> Upgrade to {plan.name}
                  </Button>
                )}
                {isCurrent && !plan.isPremium && <p className="text-[11px] text-muted-foreground">Your current plan.</p>}
                {isCurrent && plan.isPremium && (
                  <div className="flex gap-2">
                    {subscription?.cancelAtPeriodEnd ? (
                      <Button variant="outline" className="flex-1" onClick={() => manageSubscription(true)} loading={busy === "manage"}>
                        Keep my plan
                      </Button>
                    ) : (
                      <Button variant="outline" className="flex-1" onClick={() => setCancelOpen(true)} disabled={busy === "manage"}>
                        Cancel at period end
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">Storage packages</h2>
        <p className="text-[11px] text-muted-foreground">Media capacity for your uploads.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.packages.map((pkg) => {
          const isCurrent = data.currentPackageId === pkg.id || (!data.currentPackageId && pkg.slug === "free");
          const price = interval === "annual" ? pkg.annualPriceCents : pkg.monthlyPriceCents;
          return (
            <Card key={pkg.id} className={cn(isCurrent && "ring-1 ring-primary/30")}>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle className="text-[13px]">{pkg.name}</CardTitle>
                {isCurrent && <Badge variant="default">Current</Badge>}
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-lg font-semibold">{capacityLabel(pkg.capacityMb)}</p>
                <p className="text-[11px] text-muted-foreground">
                  {price === 0 ? "Included" : `${formatMoney(price, "USD")} / ${interval === "annual" ? "year" : "month"}`}
                </p>
                <p className="text-[11px] text-muted-foreground">{pkg.description}</p>
                {!isCurrent && price > 0 && (
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={() => checkout("storage", pkg.id)}
                    loading={busy === `storage-${pkg.id}`}
                    disabled={unconfigured}
                  >
                    Choose {pkg.name}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-[13px]">Billing history</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {data.invoices.length === 0 ? (
            <p className="px-4 pb-4 text-[12px] text-muted-foreground">No invoices yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead className="hidden sm:table-cell">Description</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden md:table-cell">Issued</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.invoices.map((invoice) => (
                  <TableRow key={invoice.id}>
                    <TableCell className="font-mono text-[11px]">{invoice.number}</TableCell>
                    <TableCell className="hidden max-w-[220px] truncate sm:table-cell">{invoice.items[0]?.description}</TableCell>
                    <TableCell>{formatMoney(invoice.totalCents, invoice.currency)}</TableCell>
                    <TableCell>
                      <Badge variant={invoice.status === "paid" ? "success" : invoice.status === "open" ? "warning" : "muted"}>
                        {invoice.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden text-[11px] text-muted-foreground md:table-cell">
                      {formatDate(invoice.issuedAt, "MMM d, yyyy")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[13px]">Payment attempts</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {data.payments.length === 0 ? (
            <p className="text-[12px] text-muted-foreground">No payment attempts yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.payments.map((payment) => {
                const meta = PAYMENT_STATUS[payment.status];
                return (
                  <li key={payment.id} className="flex flex-wrap items-center gap-2 py-2 text-[12px]">
                    <span className="font-medium">{formatMoney(payment.amountCents, payment.currency)}</span>
                    <Badge variant="outline">{payment.provider}</Badge>
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                    <span className="text-[10px] text-muted-foreground">{timeAgo(payment.createdAt)}</span>
                    {payment.status === "pending" && payment.checkoutUrl && (
                      <span className="ml-auto flex gap-2">
                        {payment.checkoutUrl.startsWith("/") ? (
                          <Button size="sm" variant="outline" asChild>
                            <Link href={payment.checkoutUrl}>Resume checkout</Link>
                          </Button>
                        ) : (
                          <Button size="sm" variant="outline" asChild>
                            <a href={payment.checkoutUrl} target="_blank" rel="noreferrer noopener">
                              Open checkout
                            </a>
                          </Button>
                        )}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel your subscription?</DialogTitle>
            <DialogDescription>
              {subscription
                ? `Your plan stays active until ${formatDate(subscription.currentPeriodEnd, "MMMM d, yyyy")}. After that you return to the Free plan and premium features lock. You can undo this any time before then.`
                : "You do not have an active subscription."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)} disabled={busy === "manage"}>
              Keep plan
            </Button>
            <Button variant="destructive" onClick={() => manageSubscription(false)} loading={busy === "manage"}>
              Cancel at period end
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

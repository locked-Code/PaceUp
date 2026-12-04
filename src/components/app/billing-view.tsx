"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, CreditCard, HardDrive, Info, RotateCcw, Sparkles, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import type { BillingData } from "@/server/services/billing";
import type { CheckoutQuote } from "@/server/services/billing";
import type { BillingInterval, Payment, PaymentMethod } from "@/lib/types";
import { formatBytes, formatDate, formatMoney, timeAgo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Notice } from "@/components/ui/notice";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/controls";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Stat } from "@/components/ui/empty-state";
import { Money } from "@/components/currency/money";
import { cn } from "@/lib/utils";
import {
  cancelSubscriptionAction,
  confirmSandboxPaymentAction,
  quoteCheckoutAction,
  requestRefundAction,
  resumeSubscriptionAction,
  startAddonCheckoutAction,
  startStorageCheckoutAction,
  startSubscriptionCheckoutAction,
} from "@/server/actions/billing";

const PAYMENT_STATUS: Record<Payment["status"], { label: string; variant: "success" | "warning" | "destructive" | "muted" | "info" }> = {
  pending: { label: "Pending", variant: "warning" },
  succeeded: { label: "Succeeded", variant: "success" },
  failed: { label: "Failed", variant: "destructive" },
  refunded: { label: "Refunded", variant: "muted" },
};

const METHOD_OPTIONS: { value: PaymentMethod; label: string; hint: string }[] = [
  { value: "card", label: "Card", hint: "Visa, Mastercard, Verve" },
  { value: "mobile_money", label: "Mobile money", hint: "MTN, Airtel, Orange, M-Pesa" },
  { value: "bank_transfer", label: "Bank transfer", hint: "Pay from your bank" },
  { value: "ussd", label: "USSD", hint: "Pay with a USSD code" },
];

function capacityLabel(mb: number) {
  return mb >= 1024 ? `${(mb / 1024).toLocaleString(undefined, { maximumFractionDigits: 0 })} GB` : `${mb} MB`;
}

type CheckoutTarget = {
  kind: "subscription" | "storage" | "addon";
  targetId: string;
  name: string;
};

export function BillingView({ data, sandboxPayment }: { data: BillingData; sandboxPayment?: Payment | null }) {
  const router = useRouter();
  const [interval, setInterval] = React.useState<BillingInterval>("monthly");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [target, setTarget] = React.useState<CheckoutTarget | null>(null);
  const [refundTarget, setRefundTarget] = React.useState<Payment | null>(null);

  const unconfigured = data.provider.mode === "unconfigured";
  const storagePct = Math.min(100, data.storage.percent);
  const aiPct = data.aiLimit > 0 ? Math.min(100, Math.round((data.aiUsed / data.aiLimit) * 100)) : 0;
  const subscription = data.subscription;
  const trialDaysLeft =
    subscription?.status === "trialing" && subscription.trialEndsAt
      ? Math.max(0, Math.ceil((new Date(subscription.trialEndsAt).getTime() - Date.now()) / 86_400_000))
      : 0;

  async function doCheckout(payment: { paymentId: string; checkoutUrl: string }) {
    setTarget(null);
    window.location.assign(payment.checkoutUrl);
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

  return (
    <div className="space-y-5">
      <Alert variant={unconfigured ? "warning" : "info"}>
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

      {subscription?.status === "trialing" && (
        <Notice
          variant="info"
          icon={<Sparkles />}
          title={`Free trial · ${trialDaysLeft} ${trialDaysLeft === 1 ? "day" : "days"} left`}
          action={
            <Button size="sm" asChild>
              <Link href="#plans">Compare plans</Link>
            </Button>
          }
        >
          You can create up to 3 projects during the trial. When it ends, the workspace moves to the Free plan with 2
          projects and 20 MB of storage — nothing is deleted.
        </Notice>
      )}

      {!subscription && !data.org && (
        <Notice
          variant="info"
          icon={<Info />}
          title="You’re on the Free plan"
          action={
            <Button size="sm" asChild>
              <Link href="#plans">See plans</Link>
            </Button>
          }
        >
          2 projects, 20 MB of storage and 20 AI assists per month, free forever. Paid plans add more projects, storage,
          project chat and advanced planning.
        </Notice>
      )}

      {subscription?.status === "past_due" && (
        <Notice
          variant="warning"
          icon={<TriangleAlert />}
          title="Payment needed to keep premium features"
          action={
            <Button size="sm" asChild>
              <Link href="#plans">Renew plan</Link>
            </Button>
          }
        >
          Your paid period ended{subscription.graceEndsAt ? ` and access ends ${formatDate(subscription.graceEndsAt, "MMM d, yyyy")}` : ""}.
          Selecting the same plan below renews it from today.
        </Notice>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Current plan"
          value={data.plan.name}
          hint={
            subscription
              ? `${subscription.interval} · renews ${formatDate(subscription.currentPeriodEnd, "MMM d, yyyy")}`
              : data.org
                ? "Organization plan"
                : "Free plan · no card required"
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

      {data.referralDaysAvailable > 0 && (
        <Alert variant="info">
          <Info />
          <span>
            You have {data.referralDaysAvailable} referral day{data.referralDaysAvailable === 1 ? "" : "s"} banked. They are added
            to your next paid period after checkout.
          </span>
        </Alert>
      )}

      {storagePct >= 80 && (
        <Notice
          variant={storagePct >= 100 ? "destructive" : "warning"}
          icon={<TriangleAlert />}
          title={`Storage ${storagePct}% used`}
          action={
            <Button size="sm" asChild>
              <Link href="#storage">Upgrade storage</Link>
            </Button>
          }
        >
          {storagePct >= 100
            ? "Uploads are blocked until you free space or upgrade."
            : "Upgrade soon to avoid blocked uploads."}
        </Notice>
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

      <div id="plans" className="flex scroll-mt-24 items-center justify-between">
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
              {value === "annual" && <span className="ml-1 text-[9px] text-emerald-600 dark:text-emerald-400">2 months free</span>}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.plans.map((plan) => {
          const isCurrent = plan.slug === data.plan.slug && Boolean(subscription);
          const price = interval === "annual" ? plan.priceAnnualCents : plan.priceMonthlyCents;
          return (
            <Card key={plan.id} className={cn(plan.isPremium && "border-primary/40", isCurrent && "ring-1 ring-primary/30")}>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-[14px]">
                  {plan.name}
                  {isCurrent && <Badge variant="default">Current</Badge>}
                  {plan.isPremium && <Badge variant="violet">Paid tier</Badge>}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-[12px] text-muted-foreground">{plan.description}</p>
                <div>
                  <span className="text-2xl font-semibold tracking-tight">{price === 0 ? "Free" : <Money cents={price} hint />}</span>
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
                {plan.priceMonthlyCents > 0 && (
                  <Button
                    className="w-full"
                    variant={plan.priceMonthlyCents > data.plan.priceMonthlyCents ? "default" : "outline"}
                    onClick={() => setTarget({ kind: "subscription", targetId: plan.id, name: `${plan.name} plan` })}
                    disabled={unconfigured}
                  >
                    <CreditCard />{" "}
                    {isCurrent ? "Renew" : plan.priceMonthlyCents > data.plan.priceMonthlyCents ? "Upgrade to" : "Switch to"} {plan.name}
                  </Button>
                )}
                {isCurrent && (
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
                {!plan.isPremium && <p className="text-[11px] text-muted-foreground">Free forever · upgrade for more projects, storage and chat.</p>}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div id="storage" className="flex scroll-mt-24 items-center justify-between">
        <h2 className="text-[15px] font-semibold">Storage packages</h2>
        <p className="text-[11px] text-muted-foreground">Extra capacity for uploads · amounts charge in USD.</p>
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
                  {price === 0 ? "Included" : <><Money cents={price} /> / {interval === "annual" ? "year" : "month"}</>}
                </p>
                <p className="text-[11px] text-muted-foreground">{pkg.description}</p>
                {!isCurrent && price > 0 && (
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={() => setTarget({ kind: "storage", targetId: pkg.id, name: `${pkg.name} storage` })}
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

      {data.addons.length > 0 && (
        <>
          <div id="addons" className="flex scroll-mt-24 items-center justify-between">
            <h2 className="text-[15px] font-semibold">Add-ons</h2>
            <p className="text-[11px] text-muted-foreground">
              Pay only for the extra tools you use. {data.org ? "Organization add-ons cover every member." : ""}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.addons.map((addon) => {
              const price = interval === "annual" ? addon.annualCents : addon.monthlyCents;
              const active = Boolean(addon.activeUntil);
              return (
                <Card key={addon.id} className={cn(active && "ring-1 ring-primary/30")}>
                  <CardHeader className="flex-row items-center justify-between">
                    <CardTitle className="text-[13px]">{addon.name}</CardTitle>
                    {active ? <Badge variant="success">Active</Badge> : <Badge variant="muted">Add-on</Badge>}
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <p className="text-lg font-semibold">
                      <Money cents={price} /> <span className="text-[11px] font-normal text-muted-foreground">/ {interval === "annual" ? "year" : "month"}</span>
                    </p>
                    <p className="text-[11px] text-muted-foreground">{addon.description}</p>
                    <ul className="space-y-1 text-[11px] text-muted-foreground">
                      {addon.features.slice(0, 4).map((feature) => (
                        <li key={feature}>· {feature}</li>
                      ))}
                    </ul>
                    {active && addon.activeUntil ? (
                      <p className="text-[11px] text-muted-foreground">
                        Active until {formatDate(addon.activeUntil)} ·{" "}
                        {addon.ownerType === "organization" ? "paid by your organization" : "your subscription"}
                      </p>
                    ) : null}
                    <Button
                      size="sm"
                      className="w-full"
                      variant={active ? "outline" : "default"}
                      onClick={() => setTarget({ kind: "addon", targetId: addon.id, name: `${addon.name} add-on` })}
                      disabled={unconfigured}
                    >
                      {active ? `Extend ${addon.name}` : `Add ${addon.name}`}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}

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
                const refund = data.refunds.find((row) => row.paymentId === payment.id);
                const canRefund =
                  payment.status === "succeeded" &&
                  !refund &&
                  (Date.now() - new Date(payment.createdAt).getTime()) / 86_400_000 <= data.refundWindowDays;
                return (
                  <li key={payment.id} className="flex flex-wrap items-center gap-2 py-2 text-[12px]">
                    <span className="font-medium">{formatMoney(payment.amountCents, payment.currency)}</span>
                    <Badge variant="outline">{payment.provider}</Badge>
                    {payment.method && <Badge variant="outline">{payment.method.replace("_", " ")}</Badge>}
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                    {payment.feeCents ? (
                      <span className="text-[10px] text-muted-foreground">
                        fee {formatMoney(payment.feeCents, payment.currency)} · net {formatMoney(payment.netCents ?? 0, payment.currency)}
                      </span>
                    ) : null}
                    {refund && <Badge variant="info">refund {refund.status}</Badge>}
                    <span className="text-[10px] text-muted-foreground">{timeAgo(payment.createdAt)}</span>
                    <span className="ml-auto flex gap-2">
                      {canRefund && (
                        <Button size="sm" variant="outline" onClick={() => setRefundTarget(payment)}>
                          <RotateCcw /> Request refund
                        </Button>
                      )}
                      {payment.status === "pending" && payment.checkoutUrl && (
                        payment.checkoutUrl.startsWith("/") ? (
                          <Button size="sm" variant="outline" asChild>
                            <Link href={payment.checkoutUrl}>Resume checkout</Link>
                          </Button>
                        ) : (
                          <Button size="sm" variant="outline" asChild>
                            <a href={payment.checkoutUrl} target="_blank" rel="noreferrer noopener">
                              Open checkout
                            </a>
                          </Button>
                        )
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <p className="text-[11px] text-muted-foreground">
        Card payments add a {data.feePcts.card}% processing fee; mobile money, transfer and USSD add {data.feePcts.mobile}%. The fee
        is shown before you pay and is retained by the provider. Read the{" "}
        <Link href="/legal/billing" className="text-primary hover:underline">billing policy</Link> and{" "}
        <Link href="/legal/refunds" className="text-primary hover:underline">refund policy</Link>.
      </p>

      <CheckoutDialog
        target={target}
        interval={interval}
        onClose={() => setTarget(null)}
        onReady={doCheckout}
        providerDisabled={unconfigured}
      />

      <RefundDialog payment={refundTarget} onClose={() => setRefundTarget(null)} />

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel your subscription?</DialogTitle>
            <DialogDescription>
              {subscription
                ? `Your plan stays active until ${formatDate(subscription.currentPeriodEnd, "MMMM d, yyyy")}. After that premium features lock and the workspace moves to the Free plan (2 projects, 20 MB). You can undo this any time before then.`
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

function CheckoutDialog({
  target,
  interval,
  onClose,
  onReady,
  providerDisabled,
}: {
  target: CheckoutTarget | null;
  interval: BillingInterval;
  onClose: () => void;
  onReady: (payment: { paymentId: string; checkoutUrl: string }) => void;
  providerDisabled: boolean;
}) {
  const [method, setMethod] = React.useState<PaymentMethod>("card");
  const [coupon, setCoupon] = React.useState("");
  const [appliedCoupon, setAppliedCoupon] = React.useState<string | null>(null);
  const [quote, setQuote] = React.useState<CheckoutQuote | null>(null);
  const [loadingQuote, setLoadingQuote] = React.useState(false);
  const [paying, setPaying] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(
    async (chosenMethod: PaymentMethod, code: string | null) => {
      if (!target) return;
      setLoadingQuote(true);
      setError(null);
      const res = await quoteCheckoutAction({
        kind: target.kind,
        targetId: target.targetId,
        interval,
        method: chosenMethod,
        couponCode: code,
      });
      setLoadingQuote(false);
      if (!res.ok) {
        setQuote(null);
        setError(res.error);
        return;
      }
      setQuote(res.data ?? null);
    },
    [target, interval]
  );

  React.useEffect(() => {
    if (!target) return;
    setQuote(null);
    setAppliedCoupon(null);
    setCoupon("");
    setMethod("card");
    void load("card", null);
  }, [target, load]);

  function chooseMethod(next: PaymentMethod) {
    setMethod(next);
    void load(next, appliedCoupon);
  }

  function applyCoupon() {
    const code = coupon.trim().toUpperCase();
    if (!code) return;
    setAppliedCoupon(code);
    void load(method, code);
  }

  async function pay() {
    if (!target || !quote) return;
    setPaying(true);
    setError(null);
    const result =
      target.kind === "subscription"
        ? await startSubscriptionCheckoutAction(target.targetId, interval, method, quote.couponCode)
        : target.kind === "addon"
          ? await startAddonCheckoutAction(target.targetId, interval, method, quote.couponCode)
          : await startStorageCheckoutAction(target.targetId, interval, method, quote.couponCode);
    setPaying(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (!result.data?.checkoutUrl) {
      setError("The provider did not return a checkout link.");
      return;
    }
    toast.success(result.message);
    onReady(result.data);
  }

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Checkout · {target?.name}</DialogTitle>
          <DialogDescription>
            Choose how you want to pay. The processing fee is calculated before payment, and you can review both policies
            before continuing.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>Payment method</Label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {METHOD_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => chooseMethod(option.value)}
                  aria-pressed={method === option.value}
                  className={cn(
                    "rounded-md border p-2.5 text-left transition-colors",
                    method === option.value ? "border-primary bg-primary/5" : "border-border hover:bg-muted"
                  )}
                >
                  <span className="block text-[12px] font-medium">{option.label}</span>
                  <span className="block text-[10px] text-muted-foreground">{option.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label htmlFor="coupon">Discount code (optional)</Label>
            <div className="mt-1.5 flex gap-2">
              <Input
                id="coupon"
                value={coupon}
                onChange={(event) => setCoupon(event.target.value.toUpperCase())}
                placeholder="e.g. LAUNCH20"
                className="h-9"
              />
              <Button type="button" variant="outline" onClick={applyCoupon} disabled={loadingQuote || !coupon.trim()}>
                Apply
              </Button>
            </div>
          </div>

          <div className="rounded-md border border-border bg-muted/30 p-3 text-[12px]">
            {loadingQuote && <p className="text-muted-foreground">Calculating…</p>}
            {!loadingQuote && quote && (
              <dl className="space-y-1.5">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">{quote.description}</dt>
                  <dd className="tabular-nums">{formatMoney(quote.baseCents, quote.currency)}</dd>
                </div>
                {quote.planDiscountCents > 0 && (
                  <div className="flex justify-between gap-2 text-emerald-600 dark:text-emerald-400">
                    <dt>Discount {quote.couponCode}</dt>
                    <dd className="tabular-nums">−{formatMoney(quote.planDiscountCents, quote.currency)}</dd>
                  </div>
                )}
                {quote.prorationCents > 0 && (
                  <div className="flex justify-between gap-2 text-emerald-600 dark:text-emerald-400">
                    <dt>Unused time on your current plan</dt>
                    <dd className="tabular-nums">−{formatMoney(quote.prorationCents, quote.currency)}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Processing fee ({quote.feePct}%)</dt>
                  <dd className="tabular-nums">{formatMoney(quote.feeCents, quote.currency)}</dd>
                </div>
                <div className="flex justify-between gap-2 border-t border-border pt-1.5 text-[13px] font-semibold">
                  <dt>You pay now</dt>
                  <dd className="tabular-nums">{formatMoney(quote.totalCents, quote.currency)}</dd>
                </div>
                <div className="flex justify-between gap-2 text-[10px] text-muted-foreground">
                  <dt>Amount applied to your PaceUp plan</dt>
                  <dd className="tabular-nums">{formatMoney(quote.netCents, quote.currency)}</dd>
                </div>
              </dl>
            )}
          </div>

          {error && (
            <div role="alert" className="rounded-[4px] border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
              {error}
            </div>
          )}

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            By continuing you agree to the{" "}
            <Link href="/legal/billing" target="_blank" className="text-primary hover:underline">billing policy</Link>,{" "}
            <Link href="/legal/refunds" target="_blank" className="text-primary hover:underline">refund policy</Link>,{" "}
            <Link href="/legal/terms" target="_blank" className="text-primary hover:underline">terms</Link> and{" "}
            <Link href="/legal/privacy" target="_blank" className="text-primary hover:underline">privacy notice</Link>. Your plan is
            activated only after the provider confirms the payment on our server.
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={paying}>
            Cancel
          </Button>
          <Button onClick={pay} loading={paying} disabled={!quote || loadingQuote || providerDisabled}>
            <CreditCard /> Pay {quote ? formatMoney(quote.totalCents, quote.currency) : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RefundDialog({ payment, onClose }: { payment: Payment | null; onClose: () => void }) {
  const router = useRouter();
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setReason("");
    setError(null);
  }, [payment]);

  async function submit() {
    if (!payment) return;
    setBusy(true);
    setError(null);
    const res = await requestRefundAction(payment.id, reason);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toast.success(res.message);
    onClose();
    router.refresh();
  }

  const net = payment?.netCents ?? payment?.amountCents ?? 0;
  const fee = payment?.feeCents ?? 0;

  return (
    <Dialog open={Boolean(payment)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Request a refund</DialogTitle>
          <DialogDescription>
            Refunds return the net plan amount. The payment processing fee is not refundable. Refunds are reviewed and sent
            back through the original payment method.
          </DialogDescription>
        </DialogHeader>
        {payment && (
          <div className="space-y-3 text-[12px]">
            <div className="rounded-md border border-border bg-muted/30 p-3">
              <div className="flex justify-between"><span className="text-muted-foreground">Paid</span><span>{formatMoney(payment.amountCents, payment.currency)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Processing fee retained</span><span>{formatMoney(fee, payment.currency)}</span></div>
              <div className="mt-1 flex justify-between border-t border-border pt-1 font-semibold"><span>Refundable amount</span><span>{formatMoney(net, payment.currency)}</span></div>
            </div>
            <div>
              <Label htmlFor="refund-reason">Why are you requesting this refund?</Label>
              <textarea
                id="refund-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                rows={3}
                className="mt-1.5 w-full rounded-[4px] border border-input bg-background px-3 py-2 text-[12px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
                placeholder="Optional, but it helps us process it faster."
              />
            </div>
            {error && <p role="alert" className="text-destructive">{error}</p>}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} loading={busy} disabled={!payment}>
            Submit request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso, formatMoney } from "@/lib/utils";
import type {
  BillingInterval,
  Invoice,
  Payment,
  PaymentProviderName,
  Plan,
  StoragePackage,
  Subscription,
  User,
} from "@/lib/types";
import { getActiveSubscription, getEntitlements } from "@/server/entitlements";
import { getStorageSummary, type StorageSummary } from "./storage";
import { logAudit } from "@/server/access";
import { notify } from "@/lib/notify";
import { checkRateLimit } from "@/lib/rate-limit";

export type ProviderMode = "flutterwave" | "demo" | "unconfigured";

export interface ProviderStatus {
  mode: ProviderMode;
  label: string;
  note: string;
}

/**
 * Payments are provider-independent. Entitlements are ONLY granted by the
 * server activation pipeline after a verified provider event (webhook) or, in
 * non-production sandbox mode, an explicit server-side confirmation. A success
 * page in the browser never grants anything by itself.
 */
export function paymentProviderStatus(): ProviderStatus {
  if (process.env.FLUTTERWAVE_SECRET_KEY && process.env.FLUTTERWAVE_WEBHOOK_HASH) {
    return {
      mode: "flutterwave",
      label: "Flutterwave",
      note: "Card and mobile-money checkout. Activation happens only after the signed webhook is verified server-side.",
    };
  }
  if (process.env.ENABLE_DEMO_PAYMENTS === "true" && process.env.NODE_ENV !== "production") {
    return {
      mode: "demo",
      label: "Sandbox (development only)",
      note: "Sandbox checkout for local testing. It drives the same activation pipeline as a real webhook and is disabled in production.",
    };
  }
  return {
    mode: "unconfigured",
    label: "Not configured",
    note: "No payment provider is configured. Add Flutterwave credentials (or enable sandbox payments in development) to sell subscriptions. Prices shown are catalogue prices only.",
  };
}

export interface BillingData {
  subscription: Subscription | null;
  plan: Plan;
  premium: boolean;
  plans: Plan[];
  packages: StoragePackage[];
  invoices: Invoice[];
  payments: Payment[];
  aiUsed: number;
  aiLimit: number;
  storage: StorageSummary;
  provider: ProviderStatus;
  currentPackageId: string | null;
}

export async function getBillingData(user: User): Promise<BillingData> {
  const db = getStore();
  const ctx = await getEntitlements(user);
  const [plans, packages, invoices, payments, storage] = await Promise.all([
    db.collection<Plan>("plan_definitions").find({ where: { active: true }, orderBy: { field: "order", direction: "asc" } }),
    db.collection<StoragePackage>("storage_packages").find({ where: { active: true }, orderBy: { field: "order", direction: "asc" } }),
    db.collection<Invoice>("invoices").find({
      where: { userId: user.id },
      orderBy: { field: "issuedAt", direction: "desc" },
      limit: 25,
    }),
    db.collection<Payment>("payments").find({
      where: { userId: user.id },
      orderBy: { field: "createdAt", direction: "desc" },
      limit: 25,
    }),
    getStorageSummary(user),
  ]);
  return {
    subscription: ctx.subscription,
    plan: ctx.plan,
    premium: ctx.premium,
    plans,
    packages,
    invoices,
    payments,
    aiUsed: ctx.aiUsedThisMonth,
    aiLimit: ctx.plan.limits.aiRequestsPerMonth,
    storage,
    provider: paymentProviderStatus(),
    currentPackageId: user.storagePackageId ?? null,
  };
}

function invoiceNumber(): string {
  const now = new Date();
  const stamp = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}`;
  return `INV-${stamp}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

function periodEnd(start: Date, interval: BillingInterval): Date {
  const end = new Date(start);
  if (interval === "annual") end.setUTCFullYear(end.getUTCFullYear() + 1);
  else end.setUTCMonth(end.getUTCMonth() + 1);
  return end;
}

export interface CheckoutResult {
  paymentId: string;
  checkoutUrl: string;
  provider: PaymentProviderName;
}

const FLUTTERWAVE_RATE = { limit: 5, windowMs: 60_000 };

export async function startCheckout(
  user: User,
  input: { kind: "subscription" | "storage"; targetId: string; interval: BillingInterval }
): Promise<CheckoutResult> {
  const provider = paymentProviderStatus();
  if (provider.mode === "unconfigured") {
    throw new AppError(provider.note, { status: 503, code: "payments_unconfigured" });
  }
  if (!checkRateLimit(`checkout:${user.id}`, FLUTTERWAVE_RATE.limit, FLUTTERWAVE_RATE.windowMs).ok) {
    throw new AppError("Too many checkout attempts. Please wait a minute and try again.", { status: 429 });
  }

  const db = getStore();
  let amountCents: number;
  let currency: string;
  let description: string;

  if (input.kind === "subscription") {
    const plan = await db.collection<Plan>("plan_definitions").get(input.targetId);
    if (!plan || !plan.active || !plan.isPremium) {
      throw new AppError("That plan is not available for purchase.", { status: 404 });
    }
    amountCents = input.interval === "annual" ? plan.priceAnnualCents : plan.priceMonthlyCents;
    currency = plan.currency;
    description = `${plan.name} plan · ${input.interval === "annual" ? "annual" : "monthly"}`;
  } else {
    const pkg = await db.collection<StoragePackage>("storage_packages").get(input.targetId);
    if (!pkg || !pkg.active) throw new AppError("That storage package is not available.", { status: 404 });
    amountCents = input.interval === "annual" ? pkg.annualPriceCents : pkg.monthlyPriceCents;
    currency = "USD";
    description = `${pkg.name} storage · ${pkg.capacityMb} MB`;
  }

  if (amountCents <= 0) throw new AppError("This item does not require a payment.", { status: 409 });

  const now = nowIso();
  const invoice: Invoice = {
    id: crypto.randomUUID(),
    number: invoiceNumber(),
    userId: user.id,
    items: [{ description, quantity: 1, amountCents }],
    subtotalCents: amountCents,
    totalCents: amountCents,
    currency,
    status: "open",
    kind: input.kind,
    issuedAt: now,
    dueDate: new Date(Date.now() + 86_400_000).toISOString(),
    paidAt: null,
    notes: "Activated only after server-side payment verification.",
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<Invoice>("invoices").insert(invoice);

  const payment: Payment = {
    id: crypto.randomUUID(),
    userId: user.id,
    invoiceId: invoice.id,
    provider: provider.mode === "demo" ? "demo" : "flutterwave",
    providerRef: null,
    kind: input.kind,
    targetId: input.targetId,
    interval: input.interval,
    amountCents,
    currency,
    status: "pending",
    checkoutUrl: null,
    failureReason: null,
    verifiedAt: null,
    metadata: { description, planId: input.kind === "subscription" ? input.targetId : null },
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<Payment>("payments").insert(payment);

  let checkoutUrl: string;
  if (provider.mode === "demo") {
    checkoutUrl = `/app/billing/sandbox/${payment.id}`;
  } else {
    try {
      checkoutUrl = await createFlutterwaveCheckout(user, payment, description);
    } catch (error) {
      await db.collection<Payment>("payments").update(payment.id, {
        status: "failed",
        failureReason: error instanceof Error ? error.message : "Checkout creation failed.",
        updatedAt: nowIso(),
      });
      await db.collection<Invoice>("invoices").update(invoice.id, { status: "void", updatedAt: nowIso() });
      throw error;
    }
  }

  await db.collection<Payment>("payments").update(payment.id, { checkoutUrl, updatedAt: nowIso() });
  await logAudit({
    actor: user,
    action: "billing.checkout.created",
    targetType: "payment",
    targetId: payment.id,
    meta: { kind: input.kind, provider: payment.provider, amountCents },
  });
  return { paymentId: payment.id, checkoutUrl, provider: payment.provider };
}

async function createFlutterwaveCheckout(user: User, payment: Payment, description: string): Promise<string> {
  const secret = process.env.FLUTTERWAVE_SECRET_KEY;
  const base = process.env.FLUTTERWAVE_BASE_URL ?? "https://api.flutterwave.com/v3";
  if (!secret) throw new AppError("Flutterwave is not configured.", { status: 503 });
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  const res = await fetch(`${base}/payments`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      tx_ref: payment.id,
      amount: payment.amountCents / 100,
      currency: payment.currency,
      redirect_url: `${appUrl}/app/billing?checkout=${payment.id}`,
      customer: { email: user.email, name: user.name },
      customizations: { title: "PaceUp", description },
      meta: { paymentId: payment.id, userId: user.id },
    }),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as { status?: string; message?: string; data?: { link?: string } } | null;
  if (!res.ok || body?.status !== "success" || !body.data?.link) {
    throw new AppError(body?.message ?? "Could not start checkout with Flutterwave.", { status: 502 });
  }
  return body.data.link;
}

export interface VerifiedTransaction {
  ok: boolean;
  amountCents: number;
  currency: string;
  txRef: string;
  status: string;
}

export async function verifyFlutterwaveTransaction(transactionId: number | string): Promise<VerifiedTransaction> {
  const secret = process.env.FLUTTERWAVE_SECRET_KEY;
  const base = process.env.FLUTTERWAVE_BASE_URL ?? "https://api.flutterwave.com/v3";
  if (!secret) throw new AppError("Flutterwave is not configured.", { status: 503 });
  const res = await fetch(`${base}/transactions/${encodeURIComponent(String(transactionId))}/verify`, {
    headers: { Authorization: `Bearer ${secret}` },
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as
    | { status?: string; data?: { status?: string; amount?: number; currency?: string; tx_ref?: string } }
    | null;
  const data = body?.data;
  if (!res.ok || !data) throw new AppError("Could not verify the transaction with Flutterwave.", { status: 502 });
  return {
    ok: data.status === "successful",
    amountCents: Math.round((data.amount ?? 0) * 100),
    currency: data.currency ?? "",
    txRef: data.tx_ref ?? "",
    status: data.status ?? "unknown",
  };
}

/**
 * Shared activation pipeline. Called only after a payment has been verified
 * server-side. Idempotent: re-running on an already-succeeded payment is safe.
 */
export async function activatePayment(paymentId: string, verification: { providerRef?: string | null; note?: string }): Promise<{ activated: boolean }> {
  const db = getStore();
  const payment = await db.collection<Payment>("payments").get(paymentId);
  if (!payment) throw new AppError("Payment not found.", { status: 404 });
  if (payment.status === "succeeded") return { activated: false };

  const now = nowIso();
  await db.collection<Payment>("payments").update(payment.id, {
    status: "succeeded",
    providerRef: verification.providerRef ?? payment.providerRef ?? null,
    verifiedAt: now,
    updatedAt: now,
  });
  const invoice = await db.collection<Invoice>("invoices").get(payment.invoiceId);
  if (invoice) {
    await db.collection<Invoice>("invoices").update(invoice.id, { status: "paid", paidAt: now, updatedAt: now });
  }

  if (payment.kind === "subscription") {
    const planId = (payment.metadata?.planId as string | undefined) ?? payment.targetId;
    const plan = await db.collection<Plan>("plan_definitions").get(planId);
    if (!plan) throw new AppError("Purchased plan no longer exists. Contact support.", { status: 409 });
    const existing = await getActiveSubscription(payment.userId);
    if (existing && existing.planId === plan.id) {
      const start = existing.currentPeriodEnd ? new Date(existing.currentPeriodEnd) : new Date();
      const end = periodEnd(start, payment.interval ?? "monthly");
      await db.collection<Subscription>("subscriptions").update(existing.id, {
        status: "active",
        currentPeriodEnd: end.toISOString(),
        cancelAtPeriodEnd: false,
        lastPaymentId: payment.id,
        updatedAt: now,
      });
    } else {
      if (existing) {
        await db.collection<Subscription>("subscriptions").update(existing.id, {
          status: "canceled",
          canceledAt: now,
          updatedAt: now,
        });
      }
      const start = new Date();
      const subscription: Subscription = {
        id: crypto.randomUUID(),
        userId: payment.userId,
        planId: plan.id,
        planSlug: plan.slug,
        interval: payment.interval ?? "monthly",
        status: "active",
        currentPeriodStart: start.toISOString(),
        currentPeriodEnd: periodEnd(start, payment.interval ?? "monthly").toISOString(),
        cancelAtPeriodEnd: false,
        canceledAt: null,
        trialEndsAt: null,
        provider: payment.provider,
        lastPaymentId: payment.id,
        createdAt: now,
        updatedAt: now,
      };
      await db.collection<Subscription>("subscriptions").insert(subscription);
    }
  } else {
    const user = await db.collection<User>("users").get(payment.userId);
    if (!user) throw new AppError("Account not found.", { status: 404 });
    await db.collection<User>("users").update(user.id, { storagePackageId: payment.targetId, updatedAt: now });
  }

  await notify({
    userId: payment.userId,
    type: "billing",
    title: "Payment received",
    body: `Your payment of ${formatMoney(payment.amountCents, payment.currency)} was verified and your ${payment.kind === "subscription" ? "plan" : "storage package"} is active.`,
    href: "/app/billing",
    dedupeKey: `payment:${payment.id}`,
  });
  await logAudit({
    actorId: payment.userId,
    action: "billing.payment.activated",
    targetType: "payment",
    targetId: payment.id,
    meta: { kind: payment.kind, provider: payment.provider, amountCents: payment.amountCents, note: verification.note ?? null },
  });
  return { activated: true };
}

export async function confirmSandboxPayment(userId: string, paymentId: string): Promise<void> {
  const provider = paymentProviderStatus();
  if (provider.mode !== "demo") {
    throw new AppError("Sandbox payments are not enabled.", { status: 403 });
  }
  const payment = await getStore().collection<Payment>("payments").get(paymentId);
  if (!payment || payment.userId !== userId) throw new AppError("Payment not found.", { status: 404 });
  if (payment.provider !== "demo") throw new AppError("This is not a sandbox payment.", { status: 409 });
  if (payment.status !== "pending") throw new AppError("This sandbox payment is not pending.", { status: 409 });
  await activatePayment(payment.id, { providerRef: `sandbox_${payment.id}`, note: "sandbox confirmation (development only)" });
}

export async function cancelSubscription(user: User): Promise<Subscription> {
  const subscription = await getActiveSubscription(user.id);
  if (!subscription) throw new AppError("You do not have an active subscription.", { status: 409 });
  const updated = (await getStore().collection<Subscription>("subscriptions").update(subscription.id, {
    cancelAtPeriodEnd: true,
    canceledAt: nowIso(),
    updatedAt: nowIso(),
  }))!;
  await logAudit({ actor: user, action: "billing.subscription.cancel_scheduled", targetType: "subscription", targetId: subscription.id });
  await notify({
    userId: user.id,
    type: "billing",
    title: "Subscription cancellation scheduled",
    body: `Your plan stays active until ${new Date(subscription.currentPeriodEnd).toDateString()}.`,
    href: "/app/billing",
    dedupeKey: `cancel:${subscription.id}`,
  });
  return updated;
}

export async function resumeSubscription(user: User): Promise<Subscription> {
  const subscription = await getActiveSubscription(user.id);
  if (!subscription) throw new AppError("You do not have an active subscription.", { status: 409 });
  const updated = (await getStore().collection<Subscription>("subscriptions").update(subscription.id, {
    cancelAtPeriodEnd: false,
    canceledAt: null,
    updatedAt: nowIso(),
  }))!;
  await logAudit({ actor: user, action: "billing.subscription.resume", targetType: "subscription", targetId: subscription.id });
  return updated;
}

/* ------------------------------- Webhooks ------------------------------- */

export interface WebhookResult {
  status: "processed" | "ignored" | "failed";
  message: string;
}

export async function handleFlutterwaveWebhook(rawBody: string, signature: string | null): Promise<WebhookResult> {
  const expected = process.env.FLUTTERWAVE_WEBHOOK_HASH;
  if (!expected) throw new AppError("Flutterwave webhooks are not configured.", { status: 503 });
  if (!signature || signature !== expected) {
    throw new AppError("Invalid webhook signature.", { status: 401 });
  }

  let payload: {
    event?: string;
    data?: { id?: number | string; tx_ref?: string; status?: string; amount?: number; currency?: string };
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return { status: "failed", message: "Malformed webhook payload." };
  }

  const db = getStore();
  const eventId = String(payload.data?.id ?? payload.data?.tx_ref ?? crypto.randomUUID());
  const seen = await db
    .collection("webhook_events")
    .find({ where: { provider: "flutterwave", eventId }, limit: 1 });
  if (seen.length) return { status: "ignored", message: "Duplicate webhook event." };

  const recordId = crypto.randomUUID();
  const base = { id: recordId, provider: "flutterwave", eventId, payload: payload as Record<string, unknown> };

  if (payload.event !== "charge.completed" || !payload.data?.tx_ref || payload.data.id === undefined) {
    await db.collection("webhook_events").insert({ ...base, status: "ignored", error: null, createdAt: nowIso(), updatedAt: nowIso() });
    return { status: "ignored", message: "Event is not relevant." };
  }

  const payment = await db.collection<Payment>("payments").get(payload.data.tx_ref);
  if (!payment) {
    await db.collection("webhook_events").insert({ ...base, status: "ignored", error: "Unknown payment reference.", createdAt: nowIso(), updatedAt: nowIso() });
    return { status: "ignored", message: "Unknown payment reference." };
  }

  try {
    const verified = await verifyFlutterwaveTransaction(payload.data.id);
    if (!verified.ok || verified.txRef !== payment.id) {
      throw new AppError("Transaction verification failed.", { status: 409 });
    }
    if (verified.amountCents !== payment.amountCents || verified.currency.toUpperCase() !== payment.currency.toUpperCase()) {
      throw new AppError("Verified amount or currency does not match the invoice.", { status: 409 });
    }
    const result = await activatePayment(payment.id, { providerRef: String(payload.data.id), note: "flutterwave webhook" });
    await db.collection("webhook_events").insert({ ...base, status: "processed", error: null, createdAt: nowIso(), updatedAt: nowIso() });
    return { status: "processed", message: result.activated ? "Payment activated." : "Payment already activated." };
  } catch (error) {
    await db.collection("webhook_events").insert({
      ...base,
      status: "failed",
      error: error instanceof Error ? error.message : "Webhook processing failed.",
      createdAt: nowIso(),
      updatedAt: nowIso(),
    });
    return { status: "failed", message: error instanceof Error ? error.message : "Webhook processing failed." };
  }
}

import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso, formatMoney } from "@/lib/utils";
import type {
  AddonDefinition,
  AddonSubscription,
  BillingInterval,
  Coupon,
  CouponRedemption,
  CostLedgerEntry,
  Invoice,
  Organization,
  Payment,
  PaymentMethod,
  PaymentProviderName,
  Plan,
  PlatformSettings,
  Refund,
  StoragePackage,
  Subscription,
  TrialRecord,
  User,
} from "@/lib/types";
import { getActiveSubscription, getEntitlements } from "@/server/entitlements";
import { getStorageSummary, type StorageSummary } from "./storage";
import { logAudit } from "@/server/access";
import { logAppEvent } from "./app-log";
import { notify } from "@/lib/notify";
import { checkRateLimit } from "@/lib/rate-limit";
import { getDeviceId, markDevicePaying } from "./trials";
import { applyReferralDays, qualifyReferral, vestReferrals } from "./referrals";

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

export const PAYMENT_METHODS: Record<
  PaymentMethod,
  { label: string; hint: string; flutterwave: string; feeKey: "card" | "mobile" }
> = {
  card: {
    label: "Card",
    hint: "Visa, Mastercard, Verve",
    flutterwave: "card",
    feeKey: "card",
  },
  mobile_money: {
    label: "Mobile money",
    hint: "MTN, Airtel, Orange, M-Pesa",
    flutterwave: "mobilemoney",
    feeKey: "mobile",
  },
  bank_transfer: {
    label: "Bank transfer",
    hint: "Pay from your bank account",
    flutterwave: "banktransfer",
    feeKey: "mobile",
  },
  ussd: {
    label: "USSD",
    hint: "Pay with a USSD code",
    flutterwave: "ussd",
    feeKey: "mobile",
  },
};

async function platformSettings(): Promise<PlatformSettings | null> {
  return getStore().collection<PlatformSettings>("platform_settings").get("platform");
}

function feePctFor(method: PaymentMethod, settings: PlatformSettings | null): number {
  const key = PAYMENT_METHODS[method].feeKey;
  const pct = key === "card" ? settings?.cardFeePct ?? 6 : settings?.mobileMoneyFeePct ?? 3;
  return Math.min(40, Math.max(0, pct));
}

/**
 * The buyer pays the processing fee, so the amount sent to the provider is
 * grossed up:  total = net / (1 − fee%). The platform still receives `net`.
 */
export function grossUpCents(netCents: number, feePct: number): { totalCents: number; feeCents: number } {
  const net = Math.max(0, Math.round(netCents));
  if (feePct <= 0) return { totalCents: net, feeCents: 0 };
  const totalCents = Math.ceil((net * 100) / (100 - feePct));
  return { totalCents, feeCents: totalCents - net };
}

export interface CheckoutQuote {
  kind: "subscription" | "storage" | "organization" | "addon";
  targetId: string;
  interval: BillingInterval;
  method: PaymentMethod;
  currency: string;
  description: string;
  baseCents: number;
  planDiscountCents: number;
  prorationCents: number;
  netCents: number;
  feePct: number;
  feeCents: number;
  totalCents: number;
  couponCode: string | null;
}

interface ResolvedItem {
  baseCents: number;
  currency: string;
  description: string;
  plan: Plan | null;
  couponPlanSlug: string | null;
  addon?: { slug: string; ownerType: "user" | "organization"; ownerId: string };
}

async function resolveItem(user: User, input: { kind: CheckoutQuote["kind"]; targetId: string; interval: BillingInterval }): Promise<ResolvedItem> {
  const db = getStore();
  if (input.kind === "subscription") {
    const plan = await db.collection<Plan>("plan_definitions").get(input.targetId);
    if (!plan || !plan.active || !plan.isPremium) throw new AppError("That plan is not available for purchase.", { status: 404 });
    if (plan.kind === "organization") {
      throw new AppError("The Organization plan is purchased from your organization dashboard.", { status: 409 });
    }
    return {
      baseCents: input.interval === "annual" ? plan.priceAnnualCents : plan.priceMonthlyCents,
      currency: plan.currency,
      description: `${plan.name} plan · ${input.interval === "annual" ? "annual" : "monthly"}`,
      plan,
      couponPlanSlug: plan.slug,
    };
  }
  if (input.kind === "storage") {
    const pkg = await db.collection<StoragePackage>("storage_packages").get(input.targetId);
    if (!pkg || !pkg.active) throw new AppError("That storage package is not available.", { status: 404 });
    return {
      baseCents: input.interval === "annual" ? pkg.annualPriceCents : pkg.monthlyPriceCents,
      currency: "USD",
      description: `${pkg.name} storage · ${pkg.capacityMb} MB`,
      plan: null,
      couponPlanSlug: null,
    };
  }
  if (input.kind === "addon") {
    const addon = await db.collection<AddonDefinition>("addons").get(input.targetId);
    if (!addon || !addon.active) throw new AppError("That add-on is not available.", { status: 404 });
    const org = user.orgId ? await db.collection<Organization>("organizations").get(user.orgId) : null;
    const ownerType: "user" | "organization" =
      addon.audience !== "user" && org?.status === "active" && org.ownerId === user.id ? "organization" : "user";
    if (ownerType === "user" && addon.audience === "organization") {
      throw new AppError("This add-on is purchased by the organization owner.", { status: 403 });
    }
    return {
      baseCents: input.interval === "annual" ? addon.annualCents : addon.monthlyCents,
      currency: addon.currency,
      description: `${addon.name} add-on · ${input.interval === "annual" ? "annual" : "monthly"}${
        ownerType === "organization" && org ? ` · ${org.name}` : ""
      }`,
      plan: null,
      couponPlanSlug: null,
      addon: { slug: addon.slug, ownerType, ownerId: ownerType === "organization" && org ? org.id : user.id },
    };
  }
  const org = await db.collection<Organization>("organizations").get(input.targetId);
  if (!org) throw new AppError("Organization not found.", { status: 404 });
  if (org.ownerId !== user.id) throw new AppError("Only the organization owner can pay for the organization plan.", { status: 403 });
  const base = org.priceMonthlyCents ?? 0;
  if (base <= 0) throw new AppError("Configure the organization plan before checkout.", { status: 409 });
  return {
    baseCents: input.interval === "annual" ? Math.round(base * 12 * 0.8) : base,
    currency: "USD",
    description: `${org.name} · Organization plan · ${input.interval === "annual" ? "annual" : "monthly"}`,
    plan: null,
    couponPlanSlug: null,
  };
}

async function resolveCoupon(code: string | null | undefined, planSlug: string | null, baseCents: number): Promise<{ coupon: Coupon; discountCents: number } | null> {
  if (!code) return null;
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  const rows = await getStore().collection<Coupon>("coupons").find({ where: { code: normalized }, limit: 1 });
  const coupon = rows[0];
  if (!coupon || !coupon.active) throw new AppError("That discount code is not valid.", { status: 422, code: "coupon_invalid" });
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() <= Date.now()) {
    throw new AppError("That discount code has expired.", { status: 422, code: "coupon_expired" });
  }
  if (coupon.maxRedemptions > 0 && coupon.redemptions >= coupon.maxRedemptions) {
    throw new AppError("That discount code has been fully redeemed.", { status: 422, code: "coupon_used" });
  }
  if (coupon.planSlugs.length > 0 && (!planSlug || !coupon.planSlugs.includes(planSlug))) {
    throw new AppError("That discount code does not apply to this plan.", { status: 422, code: "coupon_plan" });
  }
  const percent = Math.max(0, Math.min(100, coupon.percentOff ?? 0));
  const amount = Math.max(0, coupon.amountOffCents ?? 0);
  const discountCents = Math.min(baseCents, Math.max(Math.round((baseCents * percent) / 100), amount));
  return { coupon, discountCents };
}

async function prorationCredit(user: User, plan: Plan, interval: BillingInterval): Promise<number> {
  const existing = await getActiveSubscription(user.id);
  if (!existing || existing.status !== "active" || existing.planId === plan.id) return 0;
  const oldPlan = await getStore().collection<Plan>("plan_definitions").get(existing.planId);
  if (!oldPlan || !oldPlan.isPremium) return 0;
  const newBase = interval === "annual" ? plan.priceAnnualCents : plan.priceMonthlyCents;
  if (newBase <= oldPlan.priceMonthlyCents) return 0;
  const start = new Date(existing.currentPeriodStart).getTime();
  const end = new Date(existing.currentPeriodEnd).getTime();
  const now = Date.now();
  if (now >= end || end <= start) return 0;
  const paid = existing.interval === "annual" ? oldPlan.priceAnnualCents : oldPlan.priceMonthlyCents;
  const remainingRatio = Math.max(0, Math.min(1, (end - now) / (end - start)));
  const credit = Math.floor(paid * remainingRatio);
  return Math.max(0, Math.min(credit, newBase - 100));
}

export async function quoteCheckout(
  user: User,
  input: { kind: CheckoutQuote["kind"]; targetId: string; interval: BillingInterval; method: PaymentMethod; couponCode?: string | null }
): Promise<CheckoutQuote> {
  if (!PAYMENT_METHODS[input.method]) throw new AppError("Choose a payment method first.", { status: 422 });
  const item = await resolveItem(user, input);
  if (item.baseCents <= 0) throw new AppError("This item does not require a payment.", { status: 409 });
  const settings = await platformSettings();
  const coupon = await resolveCoupon(input.couponCode, item.couponPlanSlug, item.baseCents);
  const prorationCents = input.kind === "subscription" && item.plan ? await prorationCredit(user, item.plan, input.interval) : 0;
  const netCents = Math.max(0, item.baseCents - (coupon?.discountCents ?? 0) - prorationCents);
  const feePct = feePctFor(input.method, settings);
  const { totalCents, feeCents } = grossUpCents(netCents, feePct);
  return {
    kind: input.kind,
    targetId: input.targetId,
    interval: input.interval,
    method: input.method,
    currency: item.currency,
    description: item.description,
    baseCents: item.baseCents,
    planDiscountCents: coupon?.discountCents ?? 0,
    prorationCents,
    netCents,
    feePct,
    feeCents,
    totalCents,
    couponCode: coupon?.coupon.code ?? null,
  };
}

export interface BillingData {
  subscription: Subscription | null;
  plan: Plan;
  premium: boolean;
  org: Organization | null;
  plans: Plan[];
  packages: StoragePackage[];
  invoices: Invoice[];
  payments: Payment[];
  refunds: Refund[];
  aiUsed: number;
  aiLimit: number;
  storage: StorageSummary;
  provider: ProviderStatus;
  currentPackageId: string | null;
  referralDaysAvailable: number;
  feePcts: { card: number; mobile: number };
  refundWindowDays: number;
  addons: Array<AddonDefinition & { activeUntil: string | null; ownerType: "user" | "organization" | null }>;
}

export async function getBillingData(user: User): Promise<BillingData> {
  const db = getStore();
  await vestReferrals(user.id);
  const ctx = await getEntitlements(user);
  const [plans, packages, invoices, payments, refunds, storage, settings, refreshed, addonDefs, addonRows] = await Promise.all([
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
    db.collection<Refund>("refunds").find({ where: { userId: user.id }, orderBy: { field: "createdAt", direction: "desc" }, limit: 10 }),
    getStorageSummary(user),
    platformSettings(),
    db.collection<User>("users").get(user.id),
    db.collection<AddonDefinition>("addons").find({ where: { active: true }, orderBy: { field: "order", direction: "asc" } }),
    db.collection<AddonSubscription>("addon_subscriptions").find({
      where: { ownerType: "user", ownerId: user.id, status: "active" },
    }),
  ]);
  const orgAddonRows = ctx.org
    ? await db.collection<AddonSubscription>("addon_subscriptions").find({
        where: { ownerType: "organization", ownerId: ctx.org.id, status: "active" },
      })
    : [];
  const liveAddons = [...addonRows, ...orgAddonRows].filter(
    (row) => new Date(row.currentPeriodEnd).getTime() > Date.now()
  );
  return {
    subscription: ctx.subscription,
    plan: ctx.plan,
    premium: ctx.premium,
    org: ctx.org,
    plans: plans.filter((plan) => plan.kind !== "organization"),
    packages,
    invoices,
    payments,
    refunds,
    aiUsed: ctx.aiUsedThisMonth,
    aiLimit: ctx.plan.limits.aiRequestsPerMonth,
    storage,
    provider: paymentProviderStatus(),
    currentPackageId: user.storagePackageId ?? null,
    referralDaysAvailable: refreshed?.referralDaysAvailable ?? user.referralDaysAvailable ?? 0,
    feePcts: { card: settings?.cardFeePct ?? 6, mobile: settings?.mobileMoneyFeePct ?? 3 },
    refundWindowDays: settings?.refundWindowDays ?? 7,
    addons: addonDefs.map((definition) => {
      const row = liveAddons.find((entry) => entry.addonSlug === definition.slug);
      return { ...definition, activeUntil: row?.currentPeriodEnd ?? null, ownerType: row?.ownerType ?? null };
    }),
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
  input: {
    kind: CheckoutQuote["kind"];
    targetId: string;
    interval: BillingInterval;
    method: PaymentMethod;
    couponCode?: string | null;
  }
): Promise<CheckoutResult> {
  const provider = paymentProviderStatus();
  if (provider.mode === "unconfigured") {
    throw new AppError(provider.note, { status: 503, code: "payments_unconfigured" });
  }
  if (!checkRateLimit(`checkout:${user.id}`, FLUTTERWAVE_RATE.limit, FLUTTERWAVE_RATE.windowMs).ok) {
    throw new AppError("Too many checkout attempts. Please wait a minute and try again.", { status: 429 });
  }

  const quote = await quoteCheckout(user, input);
  if (quote.totalCents <= 0) {
    throw new AppError("This order is fully covered by credits. Contact support to apply it manually.", { status: 409 });
  }

  const db = getStore();
  const now = nowIso();
  const items = [
    { description: quote.description, quantity: 1, amountCents: quote.baseCents },
    ...(quote.planDiscountCents > 0
      ? [{ description: `Discount ${quote.couponCode ?? ""}`.trim(), quantity: 1, amountCents: -quote.planDiscountCents }]
      : []),
    ...(quote.prorationCents > 0
      ? [{ description: "Credit for unused time on your current plan", quantity: 1, amountCents: -quote.prorationCents }]
      : []),
    { description: `Payment processing (${quote.feePct}% · ${PAYMENT_METHODS[quote.method].label})`, quantity: 1, amountCents: quote.feeCents },
  ];
  const invoice: Invoice = {
    id: crypto.randomUUID(),
    number: invoiceNumber(),
    userId: user.id,
    items,
    subtotalCents: quote.netCents,
    totalCents: quote.totalCents,
    currency: quote.currency,
    status: "open",
    kind: input.kind === "organization" ? "subscription" : input.kind,
    issuedAt: now,
    dueDate: new Date(Date.now() + 86_400_000).toISOString(),
    paidAt: null,
    notes: "The processing fee is shown separately and is retained by the payment provider. Activated only after server-side payment verification.",
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<Invoice>("invoices").insert(invoice);

  const addonItem = input.kind === "addon" ? await resolveItem(user, input) : null;
  const deviceId = await getDeviceId();
  const payment: Payment = {
    id: crypto.randomUUID(),
    userId: user.id,
    invoiceId: invoice.id,
    provider: provider.mode === "demo" ? "demo" : "flutterwave",
    providerRef: null,
    kind: input.kind,
    targetId: input.targetId,
    interval: input.interval,
    amountCents: quote.totalCents,
    baseCents: quote.netCents,
    feeCents: quote.feeCents,
    netCents: quote.netCents,
    method: input.method,
    currency: quote.currency,
    status: "pending",
    checkoutUrl: null,
    failureReason: null,
    verifiedAt: null,
    metadata: {
      description: quote.description,
      planId: input.kind === "subscription" ? input.targetId : null,
      orgId: input.kind === "organization" ? input.targetId : null,
      addonSlug: addonItem?.addon?.slug ?? null,
      addonOwnerType: addonItem?.addon?.ownerType ?? null,
      addonOwnerId: addonItem?.addon?.ownerId ?? null,
      couponCode: quote.couponCode,
      planDiscountCents: quote.planDiscountCents,
      prorationCents: quote.prorationCents,
      deviceId,
      feePct: quote.feePct,
    },
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<Payment>("payments").insert(payment);

  let checkoutUrl: string;
  if (provider.mode === "demo") {
    checkoutUrl = `/app/billing/sandbox/${payment.id}`;
  } else {
    try {
      checkoutUrl = await createFlutterwaveCheckout(user, payment, quote);
    } catch (error) {
      await db.collection<Payment>("payments").update(payment.id, {
        status: "failed",
        failureReason: error instanceof Error ? error.message : "Checkout creation failed.",
        updatedAt: nowIso(),
      });
      await db.collection<Invoice>("invoices").update(invoice.id, { status: "void", updatedAt: nowIso() });
      await logAppEvent({
        userId: user.id,
        userEmail: user.email,
        category: "payment",
        action: "checkout.failed",
        status: "failed",
        summary: `Checkout could not be created: ${error instanceof Error ? error.message : "unknown provider error"}.`,
        path: "/app/billing",
        meta: { paymentId: payment.id, kind: input.kind },
      });
      throw error;
    }
  }

  await db.collection<Payment>("payments").update(payment.id, { checkoutUrl, updatedAt: nowIso() });
  await logAudit({
    actor: user,
    action: "billing.checkout.created",
    targetType: "payment",
    targetId: payment.id,
    meta: {
      kind: input.kind,
      provider: payment.provider,
      method: input.method,
      totalCents: quote.totalCents,
      netCents: quote.netCents,
      feeCents: quote.feeCents,
    },
  });
  await logAppEvent({
    userId: user.id,
    userEmail: user.email,
    category: "payment",
    action: "checkout.start",
    status: "started",
    summary: `Started ${quote.description} — ${formatMoney(quote.totalCents, quote.currency)} by ${PAYMENT_METHODS[input.method].label}.`,
    path: "/app/billing",
    meta: {
      paymentId: payment.id,
      kind: input.kind,
      provider: payment.provider,
      method: input.method,
      totalCents: quote.totalCents,
    },
  });
  return { paymentId: payment.id, checkoutUrl, provider: payment.provider };
}

async function createFlutterwaveCheckout(user: User, payment: Payment, quote: CheckoutQuote): Promise<string> {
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
      payment_options: PAYMENT_METHODS[quote.method].flutterwave,
      customer: { email: user.email, name: user.name },
      customizations: { title: "PaceUp", description: quote.description },
      meta: { paymentId: payment.id, userId: user.id, method: quote.method },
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

async function ledger(entry: Omit<CostLedgerEntry, "id" | "createdAt" | "updatedAt">): Promise<void> {
  const now = nowIso();
  await getStore().collection<CostLedgerEntry>("cost_ledger").insert({
    ...entry,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
  });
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

  const user = await db.collection<User>("users").get(payment.userId);
  if (!user) throw new AppError("Account not found.", { status: 404 });

  const settings = await platformSettings();
  const feeCents = payment.feeCents ?? 0;
  const netCents = payment.netCents ?? payment.amountCents;
  if (feeCents > 0) {
    await ledger({
      category: "payment_fee",
      amountCents: feeCents,
      currency: payment.currency,
      reference: payment.id,
      note: `${payment.provider} processing fee (${payment.method ?? "card"})`,
      occurredAt: now,
    });
  }
  const reserveCents = Math.floor((netCents * (settings?.revenueReservePct ?? 1)) / 100);
  if (reserveCents > 0) {
    await ledger({
      category: "reserve",
      amountCents: reserveCents,
      currency: payment.currency,
      reference: payment.id,
      note: "Revenue reserve held for refunds and fees",
      occurredAt: now,
    });
  }

  if (payment.kind === "addon") {
    const slug = payment.metadata?.addonSlug as string | undefined;
    const ownerType = (payment.metadata?.addonOwnerType as "user" | "organization" | undefined) ?? "user";
    const ownerId = (payment.metadata?.addonOwnerId as string | undefined) ?? payment.userId;
    if (!slug) throw new AppError("Add-on details are missing from this payment. Contact support.", { status: 409 });
    const existingRows = await db.collection<AddonSubscription>("addon_subscriptions").find({
      where: { ownerType, ownerId, addonSlug: slug, status: "active" },
      orderBy: { field: "currentPeriodEnd", direction: "desc" },
      limit: 1,
    });
    const existingAddon = existingRows[0];
    if (existingAddon && new Date(existingAddon.currentPeriodEnd).getTime() > Date.now()) {
      const end = periodEnd(new Date(existingAddon.currentPeriodEnd), payment.interval ?? "monthly");
      await db.collection<AddonSubscription>("addon_subscriptions").update(existingAddon.id, {
        currentPeriodEnd: end.toISOString(),
        lastPaymentId: payment.id,
        updatedAt: now,
      });
    } else {
      const start = new Date();
      const record: AddonSubscription = {
        id: crypto.randomUUID(),
        ownerType,
        ownerId,
        addonSlug: slug,
        interval: payment.interval ?? "monthly",
        status: "active",
        currentPeriodStart: start.toISOString(),
        currentPeriodEnd: periodEnd(start, payment.interval ?? "monthly").toISOString(),
        purchasedBy: payment.userId,
        lastPaymentId: payment.id,
        createdAt: now,
        updatedAt: now,
      };
      await db.collection<AddonSubscription>("addon_subscriptions").insert(record);
    }
  } else if (payment.kind === "subscription" || payment.kind === "organization") {
    const planId = (payment.metadata?.planId as string | undefined) ?? payment.targetId;
    const plan =
      payment.kind === "organization"
        ? (await db.collection<Plan>("plan_definitions").find({ where: { slug: "crown" }, limit: 1 }))[0] ?? null
        : await db.collection<Plan>("plan_definitions").get(planId);
    if (!plan) throw new AppError("Purchased plan no longer exists. Contact support.", { status: 409 });
    const existing = await getActiveSubscription(payment.userId);
    let activeSubscriptionId: string | null = existing?.id ?? null;
    if (existing && (existing.planId === plan.id || payment.kind === "organization")) {
      const anchor = existing.currentPeriodEnd && new Date(existing.currentPeriodEnd).getTime() > Date.now()
        ? new Date(existing.currentPeriodEnd)
        : new Date();
      const end = periodEnd(anchor, payment.interval ?? "monthly");
      await db.collection<Subscription>("subscriptions").update(existing.id, {
        status: "active",
        currentPeriodEnd: end.toISOString(),
        graceEndsAt: null,
        cancelAtPeriodEnd: false,
        lastPaymentId: payment.id,
        orgId: payment.kind === "organization" ? payment.targetId : existing.orgId ?? null,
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
        orgId: payment.kind === "organization" ? payment.targetId : null,
        seats: (payment.metadata?.seats as number | undefined) ?? undefined,
        createdAt: now,
        updatedAt: now,
      };
      await db.collection<Subscription>("subscriptions").insert(subscription);
      activeSubscriptionId = subscription.id;
    }

    if (payment.kind === "organization") {
      const org = await db.collection<Organization>("organizations").get(payment.targetId);
      if (org) {
        await db.collection<Organization>("organizations").update(org.id, {
          subscriptionId: activeSubscriptionId,
          nextInvoiceAt: periodEnd(new Date(), payment.interval ?? "monthly").toISOString(),
          status: "active",
          updatedAt: now,
        });
      }
    }

    if (plan.isPremium) {
      const trialRows = await db.collection<TrialRecord>("trials").find({ where: { userId: user.id }, limit: 1 });
      if (trialRows[0] && !trialRows[0].convertedAt) {
        await db.collection<TrialRecord>("trials").update(trialRows[0].id, { convertedAt: now, updatedAt: now });
      }
      await qualifyReferral(user.id, plan);
      const sub = await getActiveSubscription(user.id);
      if (sub) await applyReferralDays(sub, user);
    }
  } else {
    await db.collection<User>("users").update(user.id, { storagePackageId: payment.targetId, updatedAt: now });
  }

  const couponCode = (payment.metadata?.couponCode as string | undefined) ?? null;
  if (couponCode) {
    const couponRows = await db.collection<Coupon>("coupons").find({ where: { code: couponCode }, limit: 1 });
    const coupon = couponRows[0];
    if (coupon) {
      await db.collection<Coupon>("coupons").update(coupon.id, { redemptions: coupon.redemptions + 1, updatedAt: now });
      const redemption: CouponRedemption = {
        id: crypto.randomUUID(),
        couponId: coupon.id,
        userId: user.id,
        paymentId: payment.id,
        discountCents: (payment.metadata?.planDiscountCents as number | undefined) ?? 0,
        createdAt: now,
        updatedAt: now,
      };
      await db.collection<CouponRedemption>("coupon_redemptions").insert(redemption);
    }
  }

  const deviceId = (payment.metadata?.deviceId as string | undefined) ?? null;
  await markDevicePaying(user.id, deviceId);

  await notify({
    userId: payment.userId,
    type: "billing",
    title: "Payment received",
    body: `Your payment of ${formatMoney(payment.amountCents, payment.currency)} was verified and your ${
      payment.kind === "storage" ? "storage package" : payment.kind === "addon" ? "add-on" : "plan"
    } is active.`,
    href: "/app/billing",
    dedupeKey: `payment:${payment.id}`,
  });
  await logAudit({
    actorId: payment.userId,
    action: "billing.payment.activated",
    targetType: "payment",
    targetId: payment.id,
    meta: {
      kind: payment.kind,
      provider: payment.provider,
      method: payment.method ?? null,
      amountCents: payment.amountCents,
      netCents,
      feeCents,
      note: verification.note ?? null,
    },
  });
  await logAppEvent({
    userId: payment.userId,
    userEmail: user.email,
    category: "payment",
    action: "payment.succeeded",
    status: "success",
    summary: `Payment of ${formatMoney(payment.amountCents, payment.currency)} verified; ${payment.kind} became active.`,
    path: "/app/billing",
    meta: {
      paymentId: payment.id,
      kind: payment.kind,
      provider: payment.provider,
      method: payment.method ?? null,
      amountCents: payment.amountCents,
      note: verification.note ?? null,
    },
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
  await logAppEvent({
    userId: user.id,
    userEmail: user.email,
    category: "payment",
    action: "subscription.cancel",
    status: "success",
    summary: `Scheduled cancellation at the end of the current period (${new Date(subscription.currentPeriodEnd).toDateString()}).`,
    path: "/app/billing",
    meta: { subscriptionId: subscription.id, cancelAtPeriodEnd: true },
  });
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
  await logAppEvent({
    userId: user.id,
    userEmail: user.email,
    category: "payment",
    action: "subscription.resume",
    status: "success",
    summary: "Resumed the subscription; cancellation was withdrawn.",
    path: "/app/billing",
    meta: { subscriptionId: subscription.id },
  });
  return updated;
}

/* -------------------------------- Refunds -------------------------------- */

export async function requestRefund(user: User, paymentId: string, reason: string): Promise<Refund> {
  const db = getStore();
  const payment = await db.collection<Payment>("payments").get(paymentId);
  if (!payment || payment.userId !== user.id) throw new AppError("Payment not found.", { status: 404 });
  if (payment.status !== "succeeded") throw new AppError("Only a completed payment can be refunded.", { status: 409 });
  if ((payment.refundedCents ?? 0) > 0) throw new AppError("This payment was already refunded.", { status: 409 });
  const settings = await platformSettings();
  const windowDays = Math.max(0, settings?.refundWindowDays ?? 7);
  const ageDays = (Date.now() - new Date(payment.createdAt).getTime()) / 86_400_000;
  if (ageDays > windowDays) {
    throw new AppError(`The ${windowDays}-day refund window for this payment has closed.`, { status: 409, code: "refund_window_closed" });
  }
  const existing = await db.collection<Refund>("refunds").find({ where: { paymentId: payment.id }, limit: 1 });
  if (existing[0]) throw new AppError("A refund request already exists for this payment.", { status: 409 });

  const now = nowIso();
  const refund: Refund = {
    id: crypto.randomUUID(),
    paymentId: payment.id,
    userId: user.id,
    amountCents: payment.netCents ?? payment.amountCents,
    currency: payment.currency,
    reason: reason.trim().slice(0, 500) || "Customer request within the refund window",
    status: "requested",
    providerRef: null,
    failureReason: null,
    requestedBy: user.id,
    processedBy: null,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<Refund>("refunds").insert(refund);
  await notify({
    userId: user.id,
    type: "billing",
    title: "Refund requested",
    body: `We received your refund request for ${formatMoney(refund.amountCents, refund.currency)}. The processing fee is retained by the provider, so the refunded amount is the net you paid toward the plan.`,
    href: "/app/billing",
    dedupeKey: `refund-request:${refund.id}`,
  });
  await logAudit({ actor: user, action: "billing.refund.requested", targetType: "refund", targetId: refund.id, meta: { paymentId: payment.id, amountCents: refund.amountCents } });
  await logAppEvent({
    userId: user.id,
    userEmail: user.email,
    category: "payment",
    action: "refund.requested",
    status: "started",
    summary: `Requested a refund of ${formatMoney(refund.amountCents, refund.currency)} for payment ${payment.id.slice(0, 8)}.`,
    path: "/app/billing",
    meta: { refundId: refund.id, paymentId: payment.id, amountCents: refund.amountCents },
  });
  return refund;
}

/** Owner/admin action: sends the net amount back through Flutterwave. */
export async function processRefund(actor: User, refundId: string): Promise<Refund> {
  if (actor.role !== "admin") throw new AppError("Only an administrator can process refunds.", { status: 403 });
  const db = getStore();
  const refund = await db.collection<Refund>("refunds").get(refundId);
  if (!refund) throw new AppError("Refund not found.", { status: 404 });
  if (refund.status === "completed" || refund.status === "processing") throw new AppError("This refund is already in progress.", { status: 409 });
  const payment = await db.collection<Payment>("payments").get(refund.paymentId);
  if (!payment) throw new AppError("Payment not found.", { status: 404 });
  const provider = paymentProviderStatus();
  const now = nowIso();

  if (provider.mode === "demo") {
    await db.collection<Refund>("refunds").update(refund.id, {
      status: "completed",
      providerRef: `sandbox_refund_${refund.id}`,
      processedBy: actor.id,
      completedAt: now,
      updatedAt: now,
    });
    await finalizeRefund(refund, payment, "sandbox refund (development only)");
    return (await db.collection<Refund>("refunds").get(refund.id))!;
  }

  if (!payment.providerRef) {
    await db.collection<Refund>("refunds").update(refund.id, {
      status: "failed",
      failureReason: "The original transaction reference is missing.",
      processedBy: actor.id,
      completedAt: now,
      updatedAt: now,
    });
    throw new AppError("The original transaction reference is missing; process this refund in the Flutterwave dashboard.", { status: 409 });
  }

  const secret = process.env.FLUTTERWAVE_SECRET_KEY;
  const base = process.env.FLUTTERWAVE_BASE_URL ?? "https://api.flutterwave.com/v3";
  if (!secret) throw new AppError("Flutterwave is not configured.", { status: 503 });
  const res = await fetch(`${base}/transactions/${encodeURIComponent(payment.providerRef)}/refund`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({ amount: refund.amountCents / 100, comments: refund.reason }),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as { status?: string; message?: string; data?: { id?: number | string; status?: string } } | null;
  if (!res.ok || body?.status !== "success") {
    await db.collection<Refund>("refunds").update(refund.id, {
      status: "failed",
      failureReason: body?.message ?? "Flutterwave rejected the refund.",
      processedBy: actor.id,
      completedAt: now,
      updatedAt: now,
    });
    throw new AppError(body?.message ?? "Flutterwave rejected the refund.", { status: 502 });
  }
  await db.collection<Refund>("refunds").update(refund.id, {
    status: "processing",
    providerRef: String(body.data?.id ?? ""),
    processedBy: actor.id,
    updatedAt: now,
  });
  await logAudit({ actor, action: "billing.refund.submitted", targetType: "refund", targetId: refund.id, meta: { paymentId: payment.id } });
  return (await db.collection<Refund>("refunds").get(refund.id))!;
}

/**
 * Marks the money as returned, records the provider/refund costs and revokes
 * the entitlement granted by that payment. Called when Flutterwave confirms
 * completion, or for verified sandbox refunds.
 */
export async function finalizeRefund(
  refund: Refund,
  payment: Payment,
  note: string,
  providerRefundFeeCents = 0
): Promise<void> {
  const db = getStore();
  const now = nowIso();
  await db.collection<Payment>("payments").update(payment.id, {
    status: "refunded",
    refundedCents: refund.amountCents,
    refundedAt: now,
    refundReason: refund.reason,
    updatedAt: now,
  });
  const invoice = await db.collection<Invoice>("invoices").get(payment.invoiceId);
  if (invoice) await db.collection<Invoice>("invoices").update(invoice.id, { status: "refunded", updatedAt: now });
  await db.collection<Refund>("refunds").update(refund.id, { status: "completed", completedAt: now, updatedAt: now });
  await ledger({
    category: "refund",
    amountCents: refund.amountCents + providerRefundFeeCents,
    currency: refund.currency,
    reference: refund.id,
    note,
    occurredAt: now,
  });
  if (payment.kind === "addon") {
    const slug = payment.metadata?.addonSlug as string | undefined;
    const ownerType = (payment.metadata?.addonOwnerType as "user" | "organization" | undefined) ?? "user";
    const ownerId = (payment.metadata?.addonOwnerId as string | undefined) ?? payment.userId;
    if (slug) {
      const rows = await db.collection<AddonSubscription>("addon_subscriptions").find({
        where: { ownerType, ownerId, addonSlug: slug, status: "active" },
      });
      for (const row of rows) {
        await db.collection<AddonSubscription>("addon_subscriptions").update(row.id, {
          status: "canceled",
          currentPeriodEnd: now,
          updatedAt: now,
        });
      }
    }
  } else if (payment.kind === "subscription" || payment.kind === "organization") {
    const subs = await db
      .collection<Subscription>("subscriptions")
      .find({ where: { userId: payment.userId, status: { op: "in", value: ["active", "past_due", "trialing"] } } });
    for (const sub of subs) {
      await db.collection<Subscription>("subscriptions").update(sub.id, {
        status: "canceled",
        canceledAt: now,
        endedAt: now,
        currentPeriodEnd: now,
        updatedAt: now,
      });
    }
  }
  await notify({
    userId: payment.userId,
    type: "billing",
    title: "Refund completed",
    body: `${formatMoney(refund.amountCents, refund.currency)} was returned to your original payment method. The provider's processing fee is not refundable.`,
    href: "/app/billing",
    dedupeKey: `refund-done:${refund.id}`,
  });
  await logAudit({ actorId: payment.userId, action: "billing.refund.completed", targetType: "refund", targetId: refund.id, meta: { paymentId: payment.id } });
  const refundOwner = await db.collection<User>("users").get(payment.userId);
  await logAppEvent({
    userId: payment.userId,
    userEmail: refundOwner?.email ?? null,
    category: "payment",
    action: "refund.completed",
    status: "success",
    summary: `Refund of ${formatMoney(refund.amountCents, refund.currency)} completed (${note}).`,
    path: "/app/billing",
    meta: { refundId: refund.id, paymentId: payment.id, amountCents: refund.amountCents, note },
  });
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

/**
 * Renewal catch-up without stored card mandates: paid periods that end become
 * past_due with a grace window and a single reminder. Nothing is charged
 * automatically because we do not store card credentials.
 */
export async function runBillingMaintenance(userId: string): Promise<void> {
  await vestReferrals(userId);
  const rows = await getStore()
    .collection<Subscription>("subscriptions")
    .find({ where: { userId, status: "past_due" }, limit: 1 });
  const subscription = rows[0];
  if (!subscription) return;
  await notify({
    userId,
    type: "billing",
    title: "Payment needed to keep your plan",
    body: subscription.graceEndsAt
      ? `Your paid period ended. Renew before ${new Date(subscription.graceEndsAt).toDateString()} to keep premium features.`
      : "Your paid period ended. Renew to restore premium features.",
    href: "/app/billing",
    dedupeKey: `renew:${subscription.id}:${subscription.currentPeriodEnd.slice(0, 10)}`,
  });
}
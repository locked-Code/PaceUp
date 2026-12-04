"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { AppError, ok, type ActionResult } from "@/lib/errors";
import { PASSCODE_TICKET_COOKIE } from "@/lib/constants";
import { verifyPasscodeTicket } from "@/lib/auth/jwt";
import { requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import type { BillingInterval, PaymentProviderName, User } from "@/lib/types";
import {
  cancelSubscription,
  confirmSandboxPayment,
  processRefund,
  quoteCheckout,
  requestRefund,
  resumeSubscription,
  startCheckout,
  type CheckoutQuote,
} from "@/server/services/billing";

const intervalSchema = z.enum(["monthly", "annual"]);
const methodSchema = z.enum(["card", "mobile_money", "bank_transfer", "ussd"]);
const kindSchema = z.enum(["subscription", "storage", "organization", "addon"]);

async function requireBillingPasscode(user: User): Promise<void> {
  if (!user.passcodeHash) return;
  const scopes = user.passcodeScopes ?? ["app"];
  if (!scopes.includes("billing") && !scopes.includes("billingActions")) return;
  const store = await cookies();
  const ticket = await verifyPasscodeTicket(store.get(PASSCODE_TICKET_COOKIE)?.value);
  if (!ticket || ticket.sub !== user.id || !["billing", "billingActions"].includes(ticket.scope)) {
    throw new AppError("Enter your 5-digit passcode to continue with billing.", {
      status: 403,
      code: "passcode_required",
    });
  }
}

const quoteInput = z.object({
  kind: kindSchema,
  targetId: z.string().min(1),
  interval: intervalSchema,
  method: methodSchema,
  couponCode: z.string().trim().max(40).optional().nullable(),
});

export async function quoteCheckoutAction(input: {
  kind: "subscription" | "storage" | "organization" | "addon";
  targetId: string;
  interval: string;
  method: string;
  couponCode?: string | null;
}): Promise<ActionResult<CheckoutQuote>> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = parseWithFields(quoteInput, {
      ...input,
      couponCode: input.couponCode || null,
    });
    const quote = await quoteCheckout(user, {
      kind: parsed.kind,
      targetId: parsed.targetId,
      interval: parsed.interval as BillingInterval,
      method: parsed.method,
      couponCode: parsed.couponCode,
    });
    return ok(quote);
  });
}

export async function startSubscriptionCheckoutAction(
  planId: string,
  interval: string,
  method: string,
  couponCode?: string | null
): Promise<ActionResult<{ paymentId: string; checkoutUrl: string; provider: PaymentProviderName }>> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = parseWithFields(
      z.object({ planId: z.string().min(1), interval: intervalSchema, method: methodSchema, couponCode: z.string().trim().max(40).optional().nullable() }),
      { planId, interval, method, couponCode: couponCode || null }
    );
    await requireBillingPasscode(user);
    const result = await startCheckout(user, {
      kind: "subscription",
      targetId: parsed.planId,
      interval: parsed.interval as BillingInterval,
      method: parsed.method,
      couponCode: parsed.couponCode,
    });
    revalidatePath("/app/billing");
    return ok(result, "Checkout ready. Complete the payment with the provider.");
  });
}

export async function startStorageCheckoutAction(
  packageId: string,
  interval: string,
  method: string,
  couponCode?: string | null
): Promise<ActionResult<{ paymentId: string; checkoutUrl: string; provider: PaymentProviderName }>> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = parseWithFields(
      z.object({ packageId: z.string().min(1), interval: intervalSchema, method: methodSchema, couponCode: z.string().trim().max(40).optional().nullable() }),
      { packageId, interval, method, couponCode: couponCode || null }
    );
    await requireBillingPasscode(user);
    const result = await startCheckout(user, {
      kind: "storage",
      targetId: parsed.packageId,
      interval: parsed.interval as BillingInterval,
      method: parsed.method,
      couponCode: parsed.couponCode,
    });
    revalidatePath("/app/billing");
    return ok(result, "Checkout ready. Complete the payment with the provider.");
  });
}

export async function startAddonCheckoutAction(
  addonId: string,
  interval: string,
  method: string,
  couponCode?: string | null
): Promise<ActionResult<{ paymentId: string; checkoutUrl: string; provider: PaymentProviderName }>> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = parseWithFields(
      z.object({ addonId: z.string().min(1), interval: intervalSchema, method: methodSchema, couponCode: z.string().trim().max(40).optional().nullable() }),
      { addonId, interval, method, couponCode: couponCode || null }
    );
    await requireBillingPasscode(user);
    const result = await startCheckout(user, {
      kind: "addon",
      targetId: parsed.addonId,
      interval: parsed.interval as BillingInterval,
      method: parsed.method,
      couponCode: parsed.couponCode,
    });
    revalidatePath("/app/billing");
    return ok(result, "Checkout ready. Complete the payment with the provider.");
  });
}

export async function startOrganizationCheckoutAction(
  orgId: string,
  interval: string,
  method: string,
  couponCode?: string | null
): Promise<ActionResult<{ paymentId: string; checkoutUrl: string; provider: PaymentProviderName }>> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = parseWithFields(
      z.object({ orgId: z.string().min(1), interval: intervalSchema, method: methodSchema, couponCode: z.string().trim().max(40).optional().nullable() }),
      { orgId, interval, method, couponCode: couponCode || null }
    );
    await requireBillingPasscode(user);
    const result = await startCheckout(user, {
      kind: "organization",
      targetId: parsed.orgId,
      interval: parsed.interval as BillingInterval,
      method: parsed.method,
      couponCode: parsed.couponCode,
    });
    revalidatePath("/app/organization");
    revalidatePath("/app/billing");
    return ok(result, "Checkout ready. Complete the payment with the provider.");
  });
}

export async function confirmSandboxPaymentAction(paymentId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await requireBillingPasscode(user);
    await confirmSandboxPayment(user.id, paymentId);
    revalidatePath("/app/billing");
    revalidatePath("/app");
    return ok(undefined, "Sandbox payment verified — entitlements activated through the activation pipeline.");
  });
}

export async function cancelSubscriptionAction(): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await requireBillingPasscode(user);
    await cancelSubscription(user);
    revalidatePath("/app/billing");
    return ok(undefined, "Your plan will cancel at the end of the current period.");
  });
}

export async function resumeSubscriptionAction(): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await requireBillingPasscode(user);
    await resumeSubscription(user);
    revalidatePath("/app/billing");
    return ok(undefined, "Cancellation undone — your plan renews normally.");
  });
}

export async function requestRefundAction(paymentId: string, reason: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = parseWithFields(
      z.object({ paymentId: z.string().min(1), reason: z.string().trim().max(500) }),
      { paymentId, reason }
    );
    await requireBillingPasscode(user);
    await requestRefund(user, parsed.paymentId, parsed.reason);
    revalidatePath("/app/billing");
    return ok(undefined, "Refund request recorded. You will be notified when it is processed.");
  });
}

export async function processRefundAction(refundId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await processRefund(user, refundId);
    revalidatePath("/app/admin");
    revalidatePath("/app/billing");
    return ok(undefined, "Refund submitted to the payment provider.");
  });
}
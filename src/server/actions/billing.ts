"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import type { BillingInterval, PaymentProviderName } from "@/lib/types";
import {
  cancelSubscription,
  confirmSandboxPayment,
  resumeSubscription,
  startCheckout,
} from "@/server/services/billing";

const intervalSchema = z.enum(["monthly", "annual"]);

export async function startSubscriptionCheckoutAction(
  planId: string,
  interval: string
): Promise<ActionResult<{ paymentId: string; checkoutUrl: string; provider: PaymentProviderName }>> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = parseWithFields(z.object({ planId: z.string().min(1), interval: intervalSchema }), { planId, interval });
    const result = await startCheckout(user, {
      kind: "subscription",
      targetId: parsed.planId,
      interval: parsed.interval as BillingInterval,
    });
    revalidatePath("/app/billing");
    return ok(result, "Checkout ready. Complete the payment with the provider.");
  });
}

export async function startStorageCheckoutAction(
  packageId: string,
  interval: string
): Promise<ActionResult<{ paymentId: string; checkoutUrl: string; provider: PaymentProviderName }>> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = parseWithFields(z.object({ packageId: z.string().min(1), interval: intervalSchema }), {
      packageId,
      interval,
    });
    const result = await startCheckout(user, {
      kind: "storage",
      targetId: parsed.packageId,
      interval: parsed.interval as BillingInterval,
    });
    revalidatePath("/app/billing");
    return ok(result, "Checkout ready. Complete the payment with the provider.");
  });
}

export async function confirmSandboxPaymentAction(paymentId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await confirmSandboxPayment(user.id, paymentId);
    revalidatePath("/app/billing");
    revalidatePath("/app");
    return ok(undefined, "Sandbox payment verified — entitlements activated through the activation pipeline.");
  });
}

export async function cancelSubscriptionAction(): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await cancelSubscription(user);
    revalidatePath("/app/billing");
    return ok(undefined, "Your plan will cancel at the end of the current period.");
  });
}

export async function resumeSubscriptionAction(): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await resumeSubscription(user);
    revalidatePath("/app/billing");
    return ok(undefined, "Cancellation undone — your plan renews normally.");
  });
}

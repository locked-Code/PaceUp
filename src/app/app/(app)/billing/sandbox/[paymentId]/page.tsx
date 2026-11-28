import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import type { Payment } from "@/lib/types";
import { getBillingData, paymentProviderStatus } from "@/server/services/billing";
import { PageHeader } from "@/components/ui/empty-state";
import { BillingView } from "@/components/app/billing-view";

export const metadata: Metadata = { title: "Sandbox checkout" };

export default async function SandboxCheckoutPage({ params }: { params: Promise<{ paymentId: string }> }) {
  const { paymentId } = await params;
  const user = await requireUser();
  if (paymentProviderStatus().mode !== "demo") notFound();
  const payment = await getStore().collection<Payment>("payments").get(paymentId);
  if (!payment || payment.userId !== user.id) notFound();
  const data = await getBillingData(user);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Sandbox checkout"
        description="Development-only payment simulation. Disabled automatically in production."
      />
      <BillingView data={data} sandboxPayment={payment} />
    </div>
  );
}

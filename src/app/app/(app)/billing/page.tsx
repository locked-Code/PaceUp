import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getBillingData } from "@/server/services/billing";
import { PageHeader } from "@/components/ui/empty-state";
import { BillingView } from "@/components/app/billing-view";

export const metadata: Metadata = { title: "Billing" };

export default async function BillingPage() {
  const user = await requireUser();
  const data = await getBillingData(user);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Billing & plans"
        description="Manage your plan, storage capacity and payment history. Entitlements are always computed on the server from verified payments only."
      />
      <BillingView data={data} />
    {/* <div className="space-y-5">
      <PageHeader
        title="Billing & plans"
        description="Manage your plan, storage capacity and payment history. Entitlements are always computed on the server from verified payments."
      />
      <BillingView data={data} /> */}
    </div>
  );
}

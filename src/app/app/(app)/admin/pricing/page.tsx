import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import { getPricingAdminData } from "@/server/services/admin";
import { PageHeader } from "@/components/ui/empty-state";
import { AdminPricingView } from "@/components/app/admin-pricing-view";

export const metadata: Metadata = { title: "Admin · Pricing & margin" };

export default async function AdminPricingPage() {
  await requireAdmin();
  const data = await getPricingAdminData();
  return (
    <div className="space-y-4">
      <PageHeader
        title="Pricing & margin"
        description="Edit plan pricing and storage packages. Recommended prices come from the fee-aware pricing engine using your editable cost assumptions."
      />
      <AdminPricingView data={data} />
    </div>
  );
}

import type { Metadata } from "next";
import { canManagePage, requireAdminPage } from "@/server/admin-access";
import { getPricingAdminData } from "@/server/services/admin";
import { PageHeader } from "@/components/ui/empty-state";
import { AdminPricingView } from "@/components/app/admin-pricing-view";
import { AdminReadOnly } from "@/components/app/admin-readonly";

export const metadata: Metadata = { title: "Admin · Pricing & margin" };

export default async function AdminPricingPage() {
  const { access } = await requireAdminPage("pricing");
  const canManage = canManagePage(access, "pricing");
  const data = await getPricingAdminData();
  return (
    <div className="space-y-4">
      <PageHeader
        title="Pricing & margin"
        description="Edit plan pricing and storage packages. Recommended prices come from the fee-aware pricing engine using your editable cost assumptions."
      />
      {!canManage && <AdminReadOnly area="pricing and margin" />}
      <div className={canManage ? undefined : "pointer-events-none select-none opacity-70"} aria-disabled={!canManage}>
        <AdminPricingView data={data} />
      </div>
    </div>
  );
}

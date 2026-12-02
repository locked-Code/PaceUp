import type { Metadata } from "next";
import { requireAdminPage } from "@/server/admin-access";
import { getMoneyDashboard } from "@/server/services/admin";
import { PageHeader } from "@/components/ui/empty-state";
import { MoneyView } from "@/components/app/money-view";

export const metadata: Metadata = { title: "Admin · Money flow" };

export default async function AdminMoneyPage() {
  await requireAdminPage("money");
  const data = await getMoneyDashboard();
  return (
    <div className="space-y-4">
      <PageHeader
        title="Money flow"
        description="Gross → fees → refunds → net → costs → profit. Every number is computed from recorded payments, refunds and the cost ledger — nothing is estimated or fabricated."
      />
      <MoneyView data={data} />
    </div>
  );
}
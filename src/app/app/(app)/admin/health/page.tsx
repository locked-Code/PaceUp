import type { Metadata } from "next";
import { requireAdminPage } from "@/server/admin-access";
import { getSystemHealth } from "@/server/services/health";
import { PageHeader } from "@/components/ui/empty-state";
import { HealthView } from "@/components/app/health-view";

export const metadata: Metadata = { title: "Admin · System health" };

export default async function AdminHealthPage() {
  await requireAdminPage("health");
  const health = await getSystemHealth();
  return (
    <div className="space-y-4">
      <PageHeader
        title="System health"
        description="Integration status, real data volumes, recommended indexes and scale guidance. Statuses reflect the environment this server actually runs in — nothing is assumed or simulated."
      />
      <HealthView data={health} />
    </div>
  );
}

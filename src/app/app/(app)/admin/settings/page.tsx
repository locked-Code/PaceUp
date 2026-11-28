import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import { getPlatformSettings } from "@/server/services/admin";
import { PageHeader } from "@/components/ui/empty-state";
import { AdminSettingsView } from "@/components/app/admin-settings-view";

export const metadata: Metadata = { title: "Admin · Platform settings" };

export default async function AdminSettingsPage() {
  await requireAdmin();
  const settings = await getPlatformSettings();
  return (
    <div className="space-y-4">
      <PageHeader
        title="Platform settings"
        description="Support contact, feature guardrails, limits, and the editable cost model that powers the margin-aware pricing engine."
      />
      <AdminSettingsView settings={settings} />
    </div>
  );
}

import type { Metadata } from "next";
import { canManagePage, requireAdminPage } from "@/server/admin-access";
import { getPlatformSettings } from "@/server/services/admin";
import { PageHeader } from "@/components/ui/empty-state";
import { AdminSettingsView } from "@/components/app/admin-settings-view";
import { AdminReadOnly } from "@/components/app/admin-readonly";

export const metadata: Metadata = { title: "Admin · Platform settings" };

export default async function AdminSettingsPage() {
  const { access } = await requireAdminPage("settings");
  const canManage = canManagePage(access, "settings");
  const settings = await getPlatformSettings();
  return (
    <div className="space-y-4">
      <PageHeader
        title="Platform settings"
        description="Support contact, feature guardrails, limits, and the editable cost model that powers the margin-aware pricing engine."
      />
      {!canManage && <AdminReadOnly area="business controls" />}
      <div className={canManage ? undefined : "pointer-events-none select-none opacity-70"} aria-disabled={!canManage}>
        <AdminSettingsView settings={settings} />
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import { requireSuperAdminPage } from "@/server/admin-access";
import { listAssistantGrants } from "@/server/services/assistants";
import { listTesterInvites } from "@/server/services/testers";
import { getPlatformSettings } from "@/server/services/admin";
import { PageHeader } from "@/components/ui/empty-state";
import { AssistantsView } from "@/components/app/assistants-view";
import { TesterInvites } from "@/components/app/tester-invites";

export const metadata: Metadata = { title: "Admin · Assistants" };

export default async function AdminAssistantsPage() {
  await requireSuperAdminPage();
  const [grants, settings, invites] = await Promise.all([listAssistantGrants(), getPlatformSettings(), listTesterInvites()]);
  return (
    <div className="space-y-4">
      <PageHeader
        title="Assistant admins"
        description="Delegate individual admin pages. Each page can be view-only or manage, and every action an assistant takes is written to the audit log. The assistant list itself always stays with the super admin."
      />
      <AssistantsView grants={grants} limit={settings.assistantLimit && settings.assistantLimit > 0 ? settings.assistantLimit : 0} />
      <TesterInvites invites={invites} />
    </div>
  );
}
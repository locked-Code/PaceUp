import type { Metadata } from "next";
import { canManagePage, requireAdminPage } from "@/server/admin-access";
import { listSupportTickets } from "@/server/services/support";
import { PageHeader } from "@/components/ui/empty-state";
import { SupportInbox } from "@/components/app/support-inbox";

export const metadata: Metadata = { title: "Admin · Support" };

export default async function AdminSupportPage() {
  const { access } = await requireAdminPage("support");
  const canReply = canManagePage(access, "support");
  const tickets = await listSupportTickets();
  return (
    <div className="space-y-4">
      <PageHeader
        title="Support inbox"
        description="Messages from the public contact form and in-app support. Replies are emailed to the sender and kept on the ticket."
      />
      <SupportInbox tickets={tickets} canReply={canReply} />
    </div>
  );
}
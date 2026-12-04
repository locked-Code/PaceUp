import type { Metadata } from "next";
import { requireAdminPage } from "@/server/admin-access";
import { listOutbox, mailConfigured, outboxSummary } from "@/lib/mail";
import { PageHeader } from "@/components/ui/empty-state";
import { AdminEmailView } from "@/components/app/admin-email-view";

export const metadata: Metadata = { title: "Admin · Email queue" };

export default async function AdminEmailPage() {
  await requireAdminPage("email");
  const [rows, summary] = await Promise.all([listOutbox({ limit: 150 }), outboxSummary()]);
  return (
    <div className="space-y-4">
      <PageHeader
        title="Email queue"
        description="Every outbound email and SMS is written to an outbox first. Delivery through Resend is attempted once per message; failures stay visible here with their real error until retried or the cap is reached."
      />
      <AdminEmailView rows={rows} summary={summary} configured={mailConfigured()} />
    </div>
  );
}

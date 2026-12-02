import type { Metadata } from "next";
import { canManagePage, requireAdminPage } from "@/server/admin-access";
import { listAllFeedback } from "@/server/services/feedback";
import { PageHeader } from "@/components/ui/empty-state";
import { AdminFeedbackView } from "@/components/app/admin-feedback-view";

export const metadata: Metadata = { title: "Admin · Feedback" };

export default async function AdminFeedbackPage() {
  const { access } = await requireAdminPage("feedback");
  const entries = await listAllFeedback();
  return (
    <div className="space-y-4">
      <PageHeader
        title="Feedback board"
        description="Ratings, quick surveys and feature requests from members. Acknowledge each entry and move it through received → in consideration → in progress → done (or canceled). Members see the state and your note on their feedback page."
      />
      <AdminFeedbackView entries={entries} canManage={canManagePage(access, "feedback")} />
    </div>
  );
}

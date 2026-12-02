import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { listMyFeedback } from "@/server/services/feedback";
import { PageHeader } from "@/components/ui/empty-state";
import { FeedbackView } from "@/components/app/feedback-view";

export const metadata: Metadata = { title: "Feedback & surveys" };

export default async function FeedbackPage() {
  const user = await requireUser();
  const entries = await listMyFeedback(user.id);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Feedback & surveys"
        description="Rate PaceUp, answer a four-question survey or send a feature request. The team reviews every entry and publishes its status back here."
      />
      <FeedbackView entries={entries} />
    </div>
  );
}

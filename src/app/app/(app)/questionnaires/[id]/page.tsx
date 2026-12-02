import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getQuestionnaireDetail } from "@/server/services/questionnaires";
import { PageHeader } from "@/components/ui/empty-state";
import { QuestionnaireDetailView } from "@/components/app/questionnaire-detail-view";

export const metadata: Metadata = { title: "Questionnaire" };

export default async function QuestionnairePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  let detail;
  try {
    detail = await getQuestionnaireDetail(user, id);
  } catch {
    redirect("/app/questionnaires");
  }
  return (
    <div className="space-y-5">
      <PageHeader
        title="Questionnaire"
        description={detail.canManage ? "Share the link with your audience and watch responses arrive." : "Your answers are saved once and can be updated until the questionnaire closes."}
      />
      <QuestionnaireDetailView detail={detail} />
    </div>
  );
}

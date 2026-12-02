import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { listQuestionnaires, manageableTargets } from "@/server/services/questionnaires";
import { PageHeader } from "@/components/ui/empty-state";
import { QuestionnairesView } from "@/components/app/questionnaires-view";

export const metadata: Metadata = { title: "Questionnaires" };

export default async function QuestionnairesPage() {
  const user = await requireUser();
  const [summaries, targets] = await Promise.all([listQuestionnaires(user), manageableTargets(user)]);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Questionnaires"
        description="Ask your team or organization a focused set of questions and read the aggregated answers. Platform-wide questionnaires are created by the super admin; organization owners and project leaders can create theirs for their own members."
      />
      <QuestionnairesView summaries={summaries} targets={targets} />
    </div>
  );
}

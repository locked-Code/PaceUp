import type { Metadata } from "next";
import { canManagePage, requireAdminPage } from "@/server/admin-access";
import { listQuestionnaires, manageableTargets } from "@/server/services/questionnaires";
import { PageHeader } from "@/components/ui/empty-state";
import { QuestionnairesView } from "@/components/app/questionnaires-view";
import { AdminReadOnly } from "@/components/app/admin-readonly";

export const metadata: Metadata = { title: "Admin · Questionnaires" };

export default async function AdminQuestionnairesPage() {
  const { user, access } = await requireAdminPage("questionnaires");
  const canManage = canManagePage(access, "questionnaires");
  const [summaries, targets] = await Promise.all([listQuestionnaires(user), manageableTargets(user)]);
  return (
    <div className="space-y-4">
      <PageHeader
        title="Platform questionnaires"
        description="Ask every PaceUp member a question — onboarding feedback, product direction, feature priorities. Responses are aggregated here. Organization and project questionnaires created by their leaders also appear for oversight."
      />
      {!canManage && <AdminReadOnly area="platform questionnaires" />}
      <div className={canManage ? undefined : "pointer-events-none select-none opacity-70"} aria-disabled={!canManage}>
        <QuestionnairesView summaries={summaries.filter((entry) => entry.questionnaire.scope === "platform")} targets={targets} fixedScope="platform" />
      </div>
      <section>
        <h2 className="mb-2 text-[13px] font-semibold">Other spaces (oversight)</h2>
        <p className="text-[11px] text-muted-foreground">
          Organization and project questionnaires live in their own consoles. As super admin you can open any of them
          from the main questionnaires page.
        </p>
      </section>
    </div>
  );
}

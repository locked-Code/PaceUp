import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getInstitutionForUser } from "@/server/services/institutions";
import { listExams } from "@/server/services/exams";
import { PageHeader } from "@/components/ui/empty-state";
import { ExamsView } from "@/components/app/exams-view";

export const metadata: Metadata = {
  title: "Exams",
  description: "Timed institution exams with lecturer-approved questions, result slips and human review.",
};

export default async function ExamsPage() {
  const user = await requireUser();
  const institution = await getInstitutionForUser(user);
  if (!institution) redirect("/app/institution");
  const data = await listExams(user);
  return (
    <div className="space-y-4">
      <PageHeader
        title="Exams"
        description="AI drafts questions, but only lecturer-approved questions are published. Structured answers and integrity signals are for human review — never automatic penalties."
      />
      <ExamsView rows={data.rows} canManage={data.canManage} isStudent={data.isStudent} cohorts={data.cohorts} />
    </div>
  );
}

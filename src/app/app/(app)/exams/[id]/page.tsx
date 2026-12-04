import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { getInstitutionForUser } from "@/server/services/institutions";
import { getExamDetail } from "@/server/services/exams";
import { ExamDetailView } from "@/components/app/exam-detail-view";

export const metadata: Metadata = { title: "Exam" };

export default async function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const institution = await getInstitutionForUser(user);
  if (!institution) redirect("/app/institution");
  const { id } = await params;
  try {
    const detail = await getExamDetail(user, id);
    return <ExamDetailView detail={detail} />;
  } catch (error) {
    if (error instanceof AppError) notFound();
    throw error;
  }
}

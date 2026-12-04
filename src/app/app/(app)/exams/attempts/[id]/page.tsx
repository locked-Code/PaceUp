import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { getInstitutionForUser } from "@/server/services/institutions";
import { getAttemptSlip, getExamDetail } from "@/server/services/exams";
import { ExamRunner } from "@/components/app/exam-runner";
import { ExamSlip } from "@/components/app/exam-slip";

export const metadata: Metadata = { title: "Exam attempt" };

export default async function ExamAttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const institution = await getInstitutionForUser(user);
  if (!institution) redirect("/app/institution");
  const { id } = await params;
  try {
    const slip = await getAttemptSlip(user, id);
    if (!slip.attempt.submittedAt && slip.attempt.studentId === user.id) {
      const detail = await getExamDetail(user, slip.exam.id);
      const questions = detail.questions.map((question) => ({
        id: question.id,
        kind: question.kind,
        prompt: question.prompt,
        options: question.options,
        points: question.points,
      }));
      return (
        <ExamRunner
          attempt={slip.attempt}
          exam={slip.exam}
          questions={questions}
          studentName={slip.studentName}
        />
      );
    }
    return <ExamSlip slip={slip} />;
  } catch (error) {
    if (error instanceof AppError) notFound();
    throw error;
  }
}

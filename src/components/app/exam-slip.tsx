import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import type { AttemptSlip } from "@/server/services/exams";
import { timeAgo } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/empty-state";

export function ExamSlip({ slip }: { slip: AttemptSlip }) {
  const { attempt, exam, questions, canReview, studentName } = slip;
  const reviewed = attempt.reviewStatus === "reviewed";
  return (
    <div className="space-y-4">
      <PageHeader
        title="Result slip"
        description={`${exam.title} · ${studentName} · submitted ${attempt.submittedAt ? timeAgo(attempt.submittedAt) : "not yet"}`}
        actions={
          <Button asChild variant="outline">
            <Link href={`/app/exams/${exam.id}`}>Back to exam</Link>
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Final score</CardDescription>
            <CardTitle className="text-2xl">
              {reviewed ? `${attempt.finalScore}/${attempt.totalPoints}` : "Pending"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-[12px] text-muted-foreground">
            {reviewed ? "Released by your lecturer after human review." : "Structured answers await lecturer review."}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>MCQ auto-score (advisory)</CardDescription>
            <CardTitle className="text-2xl">
              {attempt.autoScore}/{attempt.autoMax}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-[12px] text-muted-foreground">
            Automatic marking of multiple-choice questions only.
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Integrity signals</CardDescription>
            <CardTitle className="text-2xl">
              {attempt.integrity.tabSwitches + attempt.integrity.blurEvents + attempt.integrity.pasteEvents}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-[12px] text-muted-foreground">
            {attempt.integrity.tabSwitches} tab · {attempt.integrity.blurEvents} focus · {attempt.integrity.pasteEvents} paste
            {attempt.lateSubmitted ? " · late submission" : ""}
          </CardContent>
        </Card>
      </div>

      <Alert variant="info">
        <span className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            Integrity signals are recorded for human review only. They never change a score automatically, and no member is
            penalized by an AI assessment. Only a lecturer releases a final result.
          </span>
        </span>
      </Alert>

      {attempt.reviewNote && (
        <Card>
          <CardHeader>
            <CardTitle className="text-[14px]">Lecturer note</CardTitle>
          </CardHeader>
          <CardContent className="whitespace-pre-wrap text-[13px]">{attempt.reviewNote}</CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Answers</CardTitle>
          <CardDescription>
            {attempt.submittedAt ? `Submitted ${timeAgo(attempt.submittedAt)}` : "Attempt in progress"} · {questions.length} questions
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {questions.map((question, index) => {
            const answer = question.answer;
            const correct = question.kind === "mcq" && answer?.choiceIndex != null && answer.choiceIndex === question.correctIndex;
            return (
              <div key={question.id} className="space-y-1.5 border-b border-border/60 pb-3 last:border-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-[13px] font-medium">
                    {index + 1}. {question.prompt}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="muted">{question.points} pt{question.points === 1 ? "" : "s"}</Badge>
                    {reviewed && question.kind === "mcq" && (
                      <Badge variant={correct ? "success" : "destructive"}>{correct ? "correct" : "wrong"}</Badge>
                    )}
                    {!attempt.submittedAt && <Badge variant="warning">in progress</Badge>}
                  </div>
                </div>
                {question.kind === "mcq" ? (
                  <ul className="space-y-0.5 text-[12px]">
                    {question.options.map((option, optionIndex) => {
                      const chosen = answer?.choiceIndex === optionIndex;
                      const isCorrect = reviewed && question.correctIndex === optionIndex;
                      return (
                        <li
                          key={optionIndex}
                          className={
                            isCorrect
                              ? "font-medium text-emerald-700 dark:text-emerald-400"
                              : chosen
                                ? "text-foreground"
                                : "text-muted-foreground"
                          }
                        >
                          {String.fromCharCode(65 + optionIndex)}. {option}
                          {chosen ? " ← your answer" : ""}
                          {isCorrect ? " ✓" : ""}
                        </li>
                      );
                    })}
                    {!answer || answer.choiceIndex == null ? (
                      <li className="text-[12px] text-muted-foreground">No answer selected.</li>
                    ) : null}
                  </ul>
                ) : (
                  <div className="rounded-md border border-border bg-muted/40 p-2 text-[13px] whitespace-pre-wrap">
                    {answer?.text?.trim() || <span className="text-muted-foreground">No answer submitted.</span>}
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {canReview && attempt.submittedAt && (
        <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
          <Clock className="size-3.5" /> You are viewing this as a lecturer.{" "}
          {reviewed ? (
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="size-3.5" /> Result released {attempt.reviewedAt ? timeAgo(attempt.reviewedAt) : ""}.
            </span>
          ) : (
            "This attempt still needs a review."
          )}
        </p>
      )}
    </div>
  );
}

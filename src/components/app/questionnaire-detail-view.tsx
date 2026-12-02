"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Lock, Users } from "lucide-react";
import { toast } from "sonner";
import type { QuestionnaireDetail } from "@/server/services/questionnaires";
import { answerQuestionnaireAction, setQuestionnaireStatusAction } from "@/server/actions/questionnaires";
import { formatDate, formatDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/controls";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

function ratingStars(value: number): string {
  return `${"★".repeat(value)}${"☆".repeat(5 - value)}`;
}

export function QuestionnaireDetailView({ detail }: { detail: QuestionnaireDetail }) {
  const router = useRouter();
  const { questionnaire } = detail;
  const initialAnswers = React.useMemo(() => {
    const map: Record<string, string> = {};
    for (const answer of detail.myAnswers ?? []) map[answer.questionId] = answer.value;
    return map;
  }, [detail.myAnswers]);
  const [answers, setAnswers] = React.useState<Record<string, string>>(initialAnswers);
  const [busy, setBusy] = React.useState(false);
  const [statusBusy, setStatusBusy] = React.useState(false);

  const closed =
    questionnaire.status !== "open" ||
    (questionnaire.closesAt ? new Date(questionnaire.closesAt).getTime() < Date.now() : false);
  const canAnswer = detail.inAudience && !closed;

  async function submit() {
    setBusy(true);
    const result = await answerQuestionnaireAction({
      questionnaireId: questionnaire.id,
      answers: Object.entries(answers).map(([questionId, value]) => ({ questionId, value })),
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Answers saved.");
    router.refresh();
  }

  async function toggleStatus() {
    setStatusBusy(true);
    const next = questionnaire.status === "open" ? "closed" : "open";
    const result = await setQuestionnaireStatusAction(questionnaire.id, next);
    setStatusBusy(false);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success(result.message ?? "Updated.");
      router.refresh();
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="space-y-4">
        <Card>
          <CardHeader className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">{detail.targetLabel}</Badge>
              <Badge variant={questionnaire.status === "open" ? "success" : "muted"}>{questionnaire.status}</Badge>
              {questionnaire.anonymous && <Badge variant="muted">Anonymous</Badge>}
              {questionnaire.closesAt && <Badge variant="outline">Closes {formatDate(questionnaire.closesAt)}</Badge>}
            </div>
            <CardTitle className="text-[16px]">{questionnaire.title}</CardTitle>
            {questionnaire.description && (
              <p className="text-[12px] leading-relaxed text-muted-foreground">{questionnaire.description}</p>
            )}
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Users className="size-3.5" /> {detail.responses.length} response{detail.responses.length === 1 ? "" : "s"}
              </span>
              <span>Created {formatDateTime(questionnaire.createdAt)}</span>
              {detail.myAnswers && <span className="text-emerald-600 dark:text-emerald-400">You answered ✓</span>}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {!canAnswer && !detail.myAnswers && (
              <Alert variant="warning">
                <Lock />
                <span>
                  {closed
                    ? "This questionnaire is closed, so answers are no longer accepted."
                    : "You are not in this questionnaire's audience."}
                </span>
              </Alert>
            )}

            {detail.myAnswers && closed && (
              <Alert variant="info">
                <CheckCircle2 />
                <span>Your answers are saved. The questionnaire is closed; results are visible to its managers.</span>
              </Alert>
            )}

            {questionnaire.questions.map((question, index) => {
              const value = answers[question.id] ?? "";
              return (
                <div key={question.id} className="space-y-1.5">
                  <p className="text-[12px] font-medium">
                    {index + 1}. {question.prompt}
                    {question.required && <span className="ml-1 text-destructive">*</span>}
                  </p>
                  {question.type === "short_text" && (
                    <Input
                      value={value}
                      disabled={!canAnswer}
                      onChange={(event) => setAnswers((prev) => ({ ...prev, [question.id]: event.target.value }))}
                      maxLength={300}
                    />
                  )}
                  {question.type === "long_text" && (
                    <Textarea
                      value={value}
                      disabled={!canAnswer}
                      onChange={(event) => setAnswers((prev) => ({ ...prev, [question.id]: event.target.value }))}
                      rows={3}
                      maxLength={2000}
                    />
                  )}
                  {question.type === "single_choice" && (
                    <div className="flex flex-wrap gap-1.5">
                      {question.options.map((option) => {
                        const selected = value === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            disabled={!canAnswer}
                            aria-pressed={selected}
                            onClick={() => setAnswers((prev) => ({ ...prev, [question.id]: option }))}
                            className={cn(
                              "rounded-full border px-2.5 py-1 text-[11px] transition-colors disabled:opacity-50",
                              selected
                                ? "border-primary/40 bg-primary/10 text-primary"
                                : "border-border text-muted-foreground hover:text-foreground"
                            )}
                          >
                            {option}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {question.type === "rating" && (
                    <div className="flex gap-1" role="radiogroup" aria-label={question.prompt}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          role="radio"
                          aria-checked={value === String(star)}
                          disabled={!canAnswer}
                          onClick={() => setAnswers((prev) => ({ ...prev, [question.id]: String(star) }))}
                          className={cn("rounded-[3px] p-0.5 text-[18px] leading-none", value && Number(value) >= star ? "text-amber-500" : "text-muted-foreground/40")}
                        >
                          ★
                        </button>
                      ))}
                    </div>
                  )}
                  {!canAnswer && value && <p className="text-[11px] text-muted-foreground">Your answer: {question.type === "rating" ? ratingStars(Number(value)) : value}</p>}
                </div>
              );
            })}

            {canAnswer && (
              <div className="flex items-center gap-2 pt-1">
                <Button onClick={submit} loading={busy} disabled={busy}>
                  {detail.myAnswers ? "Update answers" : "Submit answers"}
                </Button>
                <span className="text-[11px] text-muted-foreground">
                  {questionnaire.anonymous ? "Your name is hidden from results." : "Your name is shown with the response."}
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        {detail.canManage && (
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-[13px]">Results</CardTitle>
              <div className="flex items-center gap-2">
                <Badge variant="muted">{detail.responses.length} responses</Badge>
                <Button size="sm" variant="outline" onClick={toggleStatus} loading={statusBusy} disabled={statusBusy}>
                  {questionnaire.status === "open" ? "Close" : "Reopen"}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {questionnaire.questions.map((question) => {
                const values = detail.responses
                  .map((response) => response.answers.find((answer) => answer.questionId === question.id)?.value)
                  .filter((value): value is string => Boolean(value));
                return (
                  <div key={question.id} className="space-y-1.5">
                    <p className="text-[12px] font-medium">{question.prompt}</p>
                    {question.type === "rating" && (
                      <div className="space-y-1">
                        <p className="text-[11px] text-muted-foreground">
                          {values.length
                            ? `Average ${(values.reduce((sum, value) => sum + Number(value), 0) / values.length).toFixed(1)} / 5`
                            : "No ratings yet."}
                        </p>
                        {[5, 4, 3, 2, 1].map((star) => {
                          const count = values.filter((value) => Number(value) === star).length;
                          return (
                            <div key={star} className="flex items-center gap-2 text-[10px] text-muted-foreground">
                              <span className="w-6 tabular-nums">{star}★</span>
                              <Progress value={values.length ? (count / values.length) * 100 : 0} className="h-1 flex-1" />
                              <span className="w-4 tabular-nums text-right">{count}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {question.type === "single_choice" && (
                      <div className="space-y-1">
                        {question.options.map((option) => {
                          const count = values.filter((value) => value === option).length;
                          return (
                            <div key={option} className="flex items-center gap-2 text-[10px] text-muted-foreground">
                              <span className="w-28 truncate">{option}</span>
                              <Progress value={values.length ? (count / values.length) * 100 : 0} className="h-1 flex-1" />
                              <span className="w-4 tabular-nums text-right">{count}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {(question.type === "short_text" || question.type === "long_text") && (
                      <ul className="scroll-fade max-h-40 space-y-1 overflow-y-auto text-[11px] text-muted-foreground">
                        {values.length === 0 && <li>No answers yet.</li>}
                        {values.slice(0, 40).map((value, index) => (
                          <li key={`${question.id}-${index}`} className="rounded-[3px] bg-muted/40 px-2 py-1 text-foreground">
                            {value}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}

        {!detail.canManage && (
          <Alert variant="info">
            <Users />
            <span>
              Only the questionnaire's creator and space leaders can see aggregated results. Your individual answers are
              never shown to other members.
            </span>
          </Alert>
        )}
      </div>
    </div>
  );
}

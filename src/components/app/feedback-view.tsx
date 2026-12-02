"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { MessageSquarePlus, Star, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import type { FeedbackEntry } from "@/lib/types";
import { FEEDBACK_STATUSES, RATING_LABELS, SURVEY_QUESTIONS, feedbackStatusLabel } from "@/lib/feedback";
import { formatDateTime } from "@/lib/utils";
import { submitFeedbackAction } from "@/server/actions/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/alert";
import { Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";

const STATUS_VARIANT: Record<FeedbackEntry["status"], "default" | "info" | "warning" | "success" | "muted" | "destructive"> = {
  received: "info",
  in_consideration: "default",
  thinking: "warning",
  in_progress: "default",
  done: "success",
  canceled: "muted",
};

function ratingLabel(value: number | null): string {
  return value ? RATING_LABELS[value - 1] : "No rating";
}

export function FeedbackView({ entries }: { entries: FeedbackEntry[] }) {
  const router = useRouter();
  const [kind, setKind] = React.useState<FeedbackEntry["kind"]>("feedback");
  const [rating, setRating] = React.useState<number | null>(null);
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const answered = Object.values(answers).filter(Boolean).length;

  async function submit() {
    if (message.trim().length < 4) {
      toast.error("Add a sentence so we understand the context.");
      return;
    }
    setBusy(true);
    const result = await submitFeedbackAction({
      kind,
      rating,
      answers: SURVEY_QUESTIONS.filter((question) => answers[question.id]).map((question) => ({
        question: question.question,
        answer: answers[question.id],
      })),
      message,
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Feedback sent.");
    setRating(null);
    setAnswers({});
    setMessage("");
    router.refresh();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
      <Card>
        <CardHeader>
          <CardTitle className="text-[14px]">
            {kind === "feedback" ? "Quick feedback & rating" : "Send a feature request"}
          </CardTitle>
          <p className="text-[12px] text-muted-foreground">
            This goes straight to the PaceUp team. It is separate from project discussions and opinions, which stay
            inside your workspace.
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="inline-flex rounded-[4px] border border-border bg-muted p-0.5" role="tablist" aria-label="Feedback type">
            {[
              { value: "feedback" as const, label: "Feedback" },
              { value: "feature_request" as const, label: "Feature request" },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={kind === option.value}
                onClick={() => setKind(option.value)}
                className={cn(
                  "rounded-[3px] px-3 py-1.5 text-[12px] font-medium transition-colors",
                  kind === option.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div>
            <p className="label-caps mb-2">Rate your experience</p>
            <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Star rating">
              {[1, 2, 3, 4, 5].map((value) => {
                const active = rating !== null && value <= rating;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={rating === value}
                    aria-label={`${value} out of 5 — ${RATING_LABELS[value - 1]}`}
                    onClick={() => setRating(value === rating ? null : value)}
                    className="rounded-[3px] p-1 transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Star
                      className={cn("size-6", active ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40")}
                    />
                  </button>
                );
              })}
              <span className="ml-1 text-[12px] text-muted-foreground">{ratingLabel(rating)}</span>
            </div>
          </div>

          {kind === "feedback" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="label-caps">Quick survey</p>
                <span className="text-[11px] text-muted-foreground">
                  {answered}/{SURVEY_QUESTIONS.length} answered · optional
                </span>
              </div>
              {SURVEY_QUESTIONS.map((question) => (
                <div key={question.id}>
                  <p className="mb-1.5 text-[12px] font-medium text-foreground">{question.question}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {question.options.map((option) => {
                      const selected = answers[question.id] === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          aria-pressed={selected}
                          onClick={() =>
                            setAnswers((prev) => ({ ...prev, [question.id]: selected ? "" : option }))
                          }
                          className={cn(
                            "rounded-full border px-2.5 py-1 text-[11px] transition-colors",
                            selected
                              ? "border-primary/40 bg-primary/10 text-primary"
                              : "border-border text-muted-foreground hover:border-primary/30 hover:text-foreground"
                          )}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          <Field
            label={kind === "feedback" ? "What should we know?" : "What would you like PaceUp to do?"}
            required
            hint="Up to 4,000 characters. Do not include passwords or card details."
          >
            <Textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              rows={4}
              maxLength={4000}
              placeholder={
                kind === "feedback"
                  ? "What worked, what confused you, what felt slow…"
                  : "Describe the workflow you need and why it matters."
              }
            />
          </Field>

          <div className="flex items-center gap-3">
            <Button onClick={submit} loading={busy} disabled={busy}>
              <MessageSquarePlus /> Send to the team
            </Button>
            <span className="text-[11px] text-muted-foreground">You will see the status change on this page.</span>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <Alert variant="info">
          <ThumbsUp />
          <span>
            Every entry gets one of six states: received, in consideration, thinking about it, in progress, done or
            canceled. The team acknowledges each one — nothing is silently dropped.
          </span>
        </Alert>

        <Card>
          <CardHeader>
            <CardTitle className="text-[13px]">Your submissions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {entries.length === 0 && (
              <EmptyState title="Nothing sent yet" description="Your ratings, surveys and feature requests appear here." />
            )}
            {entries.map((entry) => (
              <div key={entry.id} className="rounded-[4px] border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="muted">{entry.kind === "feature_request" ? "Feature request" : "Feedback"}</Badge>
                    {entry.rating && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] text-amber-600 dark:text-amber-400">
                        {Array.from({ length: entry.rating }).map((_, index) => (
                          <Star key={index} className="size-3 fill-current" />
                        ))}
                      </span>
                    )}
                  </div>
                  <Badge variant={STATUS_VARIANT[entry.status]}>{feedbackStatusLabel(entry.status)}</Badge>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-[12px] leading-5 text-foreground">{entry.message}</p>
                {entry.answers.length > 0 && (
                  <dl className="mt-2 space-y-1 text-[11px] text-muted-foreground">
                    {entry.answers.map((answer) => (
                      <div key={answer.question} className="flex gap-1.5">
                        <dt className="min-w-0 flex-1 truncate">{answer.question}</dt>
                        <dd className="shrink-0 font-medium text-foreground">{answer.answer}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {entry.adminNote && (
                  <p className="mt-2 rounded-[3px] border border-primary/20 bg-primary/5 px-2 py-1.5 text-[11px] text-foreground">
                    Team note: {entry.adminNote}
                  </p>
                )}
                <p className="mt-2 text-[10px] text-muted-foreground">
                  Sent {formatDateTime(entry.createdAt)} · last update {formatDateTime(entry.updatedAt)}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          States used by the team: {FEEDBACK_STATUSES.map((status) => status.label).join(" · ")}.
        </p>
      </div>
    </div>
  );
}

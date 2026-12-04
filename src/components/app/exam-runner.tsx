"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Clock, Send } from "lucide-react";
import { toast } from "sonner";
import type { Exam, ExamAttempt, ExamIntegritySignals } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/alert";
import { Textarea } from "@/components/ui/input";
import { submitExamAttemptAction } from "@/server/actions/exams";

export interface RunnerQuestion {
  id: string;
  kind: "mcq" | "structured";
  prompt: string;
  options: string[];
  points: number;
}

interface AnswerState {
  choiceIndex: number | null;
  text: string;
}

function formatRemaining(ms: number) {
  if (ms <= 0) return "0:00";
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function ExamRunner({
  attempt,
  exam,
  questions,
  studentName,
}: {
  attempt: ExamAttempt;
  exam: Exam;
  questions: RunnerQuestion[];
  studentName: string;
}) {
  const router = useRouter();
  const [answers, setAnswers] = React.useState<Record<string, AnswerState>>(() =>
    Object.fromEntries(questions.map((question) => [question.id, { choiceIndex: null, text: "" }]))
  );
  const [signals, setSignals] = React.useState<ExamIntegritySignals>(
    attempt.integrity ?? { tabSwitches: 0, blurEvents: 0, pasteEvents: 0, lastHeartbeatAt: null }
  );
  const [remaining, setRemaining] = React.useState(() => new Date(attempt.deadlineAt).getTime() - Date.now());
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    const timer = window.setInterval(() => {
      setRemaining(new Date(attempt.deadlineAt).getTime() - Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attempt.deadlineAt]);

  React.useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === "hidden") {
        setSignals((prev) => ({ ...prev, tabSwitches: prev.tabSwitches + 1 }));
      }
    }
    function onBlur() {
      setSignals((prev) => ({ ...prev, blurEvents: prev.blurEvents + 1 }));
    }
    function onPaste() {
      setSignals((prev) => ({ ...prev, pasteEvents: prev.pasteEvents + 1 }));
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("paste", onPaste);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("paste", onPaste);
    };
  }, []);

  const answered = questions.filter((question) => {
    const answer = answers[question.id];
    return question.kind === "mcq" ? answer?.choiceIndex != null : Boolean(answer?.text.trim());
  }).length;

  async function submit() {
    setBusy(true);
    const result = await submitExamAttemptAction(attempt.id, {
      answers: questions.map((question) => ({
        questionId: question.id,
        choiceIndex: answers[question.id]?.choiceIndex ?? null,
        text: answers[question.id]?.text.trim() || null,
      })),
      integrity: signals,
    });
    setBusy(false);
    if (!result.ok) return toast.error(result.error);
    toast.success(result.message ?? "Submitted.");
    setConfirmOpen(false);
    router.replace(`/app/exams/attempts/${attempt.id}`);
    router.refresh();
  }

  const expired = remaining <= 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
        <div>
          <p className="text-[13px] font-medium">
            {exam.title} · {studentName}
          </p>
          <p className="text-[12px] text-muted-foreground">{exam.instructions || "Answer every question, then submit."}</p>
        </div>
        <Badge variant={expired ? "destructive" : remaining < 5 * 60_000 ? "warning" : "muted"} className="text-[12px]">
          <Clock className="mr-1 size-3.5" /> {formatRemaining(remaining)}
        </Badge>
      </div>

      <Alert variant="info">
        <span>
          Your tab switches, focus changes and pastes are recorded for your lecturer to review. They do not automatically
          reduce your score — a human decides. Submit before the timer ends.
        </span>
      </Alert>

      {questions.map((question, index) => (
        <Card key={question.id}>
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <CardTitle className="text-[14px]">
                {index + 1}. {question.prompt}
              </CardTitle>
              <Badge variant="muted">{question.points} pt{question.points === 1 ? "" : "s"}</Badge>
            </div>
            <CardDescription>
              {question.kind === "mcq" ? "Choose one answer." : "Write your answer. Your lecturer grades this."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {question.kind === "mcq" ? (
              question.options.map((option, optionIndex) => (
                <label
                  key={optionIndex}
                  className={`flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2 text-[13px] ${
                    answers[question.id]?.choiceIndex === optionIndex ? "border-primary bg-primary/5" : "border-border"
                  }`}
                >
                  <input
                    type="radio"
                    name={question.id}
                    className="mt-0.5"
                    checked={answers[question.id]?.choiceIndex === optionIndex}
                    onChange={() =>
                      setAnswers((prev) => ({ ...prev, [question.id]: { ...prev[question.id], choiceIndex: optionIndex } }))
                    }
                  />
                  <span>
                    {String.fromCharCode(65 + optionIndex)}. {option}
                  </span>
                </label>
              ))
            ) : (
              <Textarea
                rows={5}
                value={answers[question.id]?.text ?? ""}
                onChange={(event) =>
                  setAnswers((prev) => ({ ...prev, [question.id]: { ...prev[question.id], text: event.target.value } }))
                }
                placeholder="Type your answer…"
              />
            )}
          </CardContent>
        </Card>
      ))}

      <div className="sticky bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background/95 px-3 py-2 backdrop-blur">
        <p className="text-[12px] text-muted-foreground">
          {answered}/{questions.length} answered
        </p>
        <Button onClick={() => setConfirmOpen(true)} disabled={busy}>
          <Send className="size-4" /> Submit attempt
        </Button>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit exam?</DialogTitle>
            <DialogDescription>You can only submit once. Unanswered questions score zero.</DialogDescription>
          </DialogHeader>
          {answered < questions.length && (
            <Alert variant="warning">
              <span className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>
                  {questions.length - answered} question{questions.length - answered === 1 ? " is" : "s are"} still
                  unanswered.
                </span>
              </span>
            </Alert>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Keep working
            </Button>
            <Button onClick={submit} disabled={busy}>
              {busy ? "Submitting…" : "Submit now"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

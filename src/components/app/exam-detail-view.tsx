"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { ExamDetail } from "@/server/services/exams";
import type { ExamQuestion, ExamQuestionKind } from "@/lib/types";
import { timeAgo } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Alert, Field } from "@/components/ui/alert";
import { Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/controls";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/ui/empty-state";
import {
  addExamQuestionAction,
  deleteExamQuestionAction,
  generateExamQuestionsAction,
  publishExamAction,
  reviewExamAttemptAction,
  startExamAttemptAction,
  updateExamQuestionAction,
} from "@/server/actions/exams";
import type { ExamAttempt } from "@/lib/types";

const STATUS_VARIANT = { draft: "muted", published: "success", closed: "warning" } as const;

interface QuestionDraft {
  kind: ExamQuestionKind;
  prompt: string;
  options: string[];
  correctIndex: number;
  points: number;
  approved: boolean;
}

export function ExamDetailView({ detail }: { detail: ExamDetail }) {
  const router = useRouter();
  const { exam, questions, canManage, myAttempt, attempts, studentNames, cohortName, totalPoints } = detail;
  const [busy, setBusy] = React.useState<string | null>(null);
  const [aiOpen, setAiOpen] = React.useState(false);
  const [brief, setBrief] = React.useState("");
  const [aiCount, setAiCount] = React.useState("5");
  const [aiKind, setAiKind] = React.useState<"mixed" | "mcq" | "structured">("mixed");
  const [addOpen, setAddOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ExamQuestion | null>(null);
  const [reviewing, setReviewing] = React.useState<ExamAttempt | null>(null);
  const [reviewScore, setReviewScore] = React.useState("0");
  const [reviewNote, setReviewNote] = React.useState("");

  async function publish() {
    setBusy("publish");
    const result = await publishExamAction(exam.id);
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success(result.message ?? "Exam published.");
    router.refresh();
  }

  async function generate() {
    setBusy("ai");
    const result = await generateExamQuestionsAction(exam.id, {
      brief,
      count: Number(aiCount) || 5,
      kind: aiKind,
    });
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success(result.message ?? "AI questions added.");
    setAiOpen(false);
    setBrief("");
    router.refresh();
  }

  async function removeQuestion(question: ExamQuestion) {
    if (!window.confirm("Delete this question?")) return;
    setBusy(question.id);
    const result = await deleteExamQuestionAction(question.id, exam.id);
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success("Question removed.");
    router.refresh();
  }

  async function start() {
    setBusy("start");
    const result = await startExamAttemptAction(exam.id);
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    router.push(`/app/exams/attempts/${result.data?.id ?? ""}`);
  }

  async function release() {
    if (!reviewing) return;
    setBusy(reviewing.id);
    const result = await reviewExamAttemptAction(reviewing.id, {
      finalScore: Number(reviewScore) || 0,
      note: reviewNote || null,
    });
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success(result.message ?? "Result released.");
    setReviewing(null);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={exam.title}
        description={`${exam.durationMinutes} minutes · ${cohortName ?? "All students"} · ${totalPoints} points${
          exam.instructions ? ` — ${exam.instructions}` : ""
        }`}
        actions={
          <div className="flex items-center gap-2">
            <Badge variant={STATUS_VARIANT[exam.status]}>{exam.status}</Badge>
            {canManage && exam.status === "draft" && (
              <Button onClick={publish} disabled={busy === "publish" || questions.every((question) => !question.approved)}>
                {busy === "publish" ? "Publishing…" : "Publish exam"}
              </Button>
            )}
            {!canManage && exam.status === "published" && !myAttempt?.submittedAt && (
              <Button onClick={start} disabled={busy === "start"}>
                {myAttempt ? "Continue attempt" : "Start exam"}
              </Button>
            )}
          </div>
        }
      />

      <Alert variant="info">
        <span>
          Integrity signals (tab switches, focus loss, pasting) are recorded to help a human reviewer — they never change a
          score automatically. Structured answers are graded only after lecturer review.
        </span>
      </Alert>

      {canManage ? (
        <>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setAiOpen(true)}>
              <Sparkles className="size-4" /> Generate with AI
            </Button>
            <Button variant="outline" onClick={() => setAddOpen(true)}>
              <Plus className="size-4" /> Add question
            </Button>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Questions</CardTitle>
              <CardDescription>
                {questions.filter((question) => question.approved).length}/{questions.length} approved. Editing a question
                resets it to draft until you approve it again.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {questions.length === 0 && <p className="text-[13px] text-muted-foreground">No questions yet.</p>}
              {questions.map((question, index) => (
                <div key={question.id} className="rounded-md border border-border p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium">
                        {index + 1}. {question.prompt}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge variant="muted">{question.kind === "mcq" ? "Multiple choice" : "Structured"}</Badge>
                        <Badge variant="muted">{question.points} pt{question.points === 1 ? "" : "s"}</Badge>
                        {question.aiGenerated && <Badge variant="violet">AI draft</Badge>}
                        <Badge variant={question.approved ? "success" : "warning"}>
                          {question.approved ? "approved" : "needs review"}
                        </Badge>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button size="sm" variant="outline" onClick={() => setEditing(question)}>
                        <Pencil className="size-3.5" /> Review
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => removeQuestion(question)} disabled={busy === question.id}>
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                  {question.kind === "mcq" && (
                    <ul className="mt-2 space-y-1 text-[12px]">
                      {question.options.map((option, optionIndex) => (
                        <li key={optionIndex} className={optionIndex === question.correctIndex ? "font-medium text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}>
                          {String.fromCharCode(65 + optionIndex)}. {option}
                          {optionIndex === question.correctIndex ? " ✓" : ""}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Attempts</CardTitle>
              <CardDescription>Auto-scored MCQs are advisory until you release a final result.</CardDescription>
            </CardHeader>
            <CardContent>
              {attempts.length === 0 ? (
                <p className="text-[13px] text-muted-foreground">No attempts yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>Submitted</TableHead>
                      <TableHead>MCQ auto</TableHead>
                      <TableHead>Signals</TableHead>
                      <TableHead>Result</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attempts.map((attempt) => (
                      <TableRow key={attempt.id}>
                        <TableCell>
                          <p className="font-medium">{studentNames[attempt.studentId] ?? "Student"}</p>
                          {attempt.lateSubmitted && <Badge variant="warning">late submit</Badge>}
                        </TableCell>
                        <TableCell className="text-[12px] text-muted-foreground">
                          {attempt.submittedAt ? timeAgo(attempt.submittedAt) : "in progress"}
                        </TableCell>
                        <TableCell className="text-[12px]">
                          {attempt.submittedAt ? `${attempt.autoScore}/${attempt.autoMax}` : "—"}
                        </TableCell>
                        <TableCell className="text-[12px]">
                          {attempt.flagged ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                              <AlertTriangle className="size-3.5" /> flagged for review
                            </span>
                          ) : (
                            <span className="text-muted-foreground">
                              {attempt.integrity.tabSwitches} tab · {attempt.integrity.pasteEvents} paste
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-[12px]">
                          {attempt.reviewStatus === "reviewed" ? (
                            <Badge variant="success">
                              {attempt.finalScore}/{attempt.totalPoints}
                            </Badge>
                          ) : (
                            <Badge variant="warning">pending review</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button asChild size="sm" variant="ghost">
                              <Link href={`/app/exams/attempts/${attempt.id}`}>Slip</Link>
                            </Button>
                            {attempt.submittedAt && (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setReviewing(attempt);
                                  setReviewScore(String(attempt.finalScore ?? attempt.autoScore));
                                  setReviewNote(attempt.reviewNote ?? "");
                                }}
                              >
                                {attempt.reviewStatus === "reviewed" ? "Update" : "Review"}
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Your attempt</CardTitle>
            <CardDescription>One attempt per exam. The timer cannot be paused once started.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-[13px]">
            {!myAttempt && exam.status === "published" && (
              <p className="text-muted-foreground">You have not started this exam yet.</p>
            )}
            {myAttempt && !myAttempt.submittedAt && (
              <Button asChild>
                <Link href={`/app/exams/attempts/${myAttempt.id}`}>Continue attempt</Link>
              </Button>
            )}
            {myAttempt?.submittedAt && (
              <Button asChild variant="outline">
                <Link href={`/app/exams/attempts/${myAttempt.id}`}>
                  {myAttempt.reviewStatus === "reviewed"
                    ? `View result (${myAttempt.finalScore}/${myAttempt.totalPoints})`
                    : "View submission"}
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={aiOpen} onOpenChange={setAiOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate AI draft questions</DialogTitle>
            <DialogDescription>Drafts are unapproved. Read, edit and approve each one before publishing.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Topic, level and constraints">
              <Textarea
                rows={4}
                value={brief}
                onChange={(event) => setBrief(event.target.value)}
                placeholder="Second-year data structures: arrays, linked lists, stacks. One numerical question on complexity."
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Questions">
                <Input inputMode="numeric" value={aiCount} onChange={(event) => setAiCount(event.target.value)} />
              </Field>
              <Field label="Type">
                <Select value={aiKind} onValueChange={(value) => setAiKind(value as typeof aiKind)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mixed">Mixed</SelectItem>
                    <SelectItem value="mcq">Multiple choice</SelectItem>
                    <SelectItem value="structured">Structured</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAiOpen(false)}>
              Cancel
            </Button>
            <Button onClick={generate} disabled={busy === "ai" || brief.trim().length < 10}>
              {busy === "ai" ? "Generating…" : "Generate drafts"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <QuestionDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        examId={exam.id}
        onSaved={() => router.refresh()}
      />

      {editing && (
        <QuestionDialog
          open={Boolean(editing)}
          onOpenChange={(open) => !open && setEditing(null)}
          examId={exam.id}
          question={editing}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}

      <Dialog open={Boolean(reviewing)} onOpenChange={(open) => !open && setReviewing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Review attempt</DialogTitle>
            <DialogDescription>
              {reviewing ? `${studentNames[reviewing.studentId] ?? "Student"} · auto MCQ ${reviewing.autoScore}/${reviewing.autoMax}` : ""}
            </DialogDescription>
          </DialogHeader>
          {reviewing && (
            <div className="space-y-3">
              <Alert variant="warning">
                <span className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>
                    Integrity signals are indicators, not proof. Review the answer sheet before deciding. Never fail a
                    student from AI or signal data alone.
                  </span>
                </span>
              </Alert>
              <p className="text-[12px] text-muted-foreground">
                Signals: {reviewing.integrity.tabSwitches} tab switches · {reviewing.integrity.blurEvents} focus losses ·{" "}
                {reviewing.integrity.pasteEvents} pastes{reviewing.lateSubmitted ? " · submitted late" : ""}
              </p>
              <Field label={`Final score (0–${reviewing.totalPoints})`}>
                <Input inputMode="numeric" value={reviewScore} onChange={(event) => setReviewScore(event.target.value)} />
              </Field>
              <Field label="Note to student (optional)">
                <Textarea rows={3} value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} />
              </Field>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewing(null)}>
              Cancel
            </Button>
            <Button onClick={release} disabled={busy === reviewing?.id}>
              <CheckCircle2 className="size-4" /> Release result
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function QuestionDialog({
  open,
  onOpenChange,
  examId,
  question,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  examId: string;
  question?: ExamQuestion;
  onSaved: () => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [draft, setDraft] = React.useState<QuestionDraft>({
    kind: "mcq",
    prompt: "",
    options: ["", ""],
    correctIndex: 0,
    points: 1,
    approved: false,
  });

  React.useEffect(() => {
    if (!open) return;
    setDraft(
      question
        ? {
            kind: question.kind,
            prompt: question.prompt,
            options: question.kind === "mcq" ? [...question.options, "", "", "", ""].slice(0, Math.max(2, question.options.length)) : ["", ""],
            correctIndex: question.correctIndex ?? 0,
            points: question.points,
            approved: question.approved,
          }
        : { kind: "mcq", prompt: "", options: ["", ""], correctIndex: 0, points: 1, approved: false }
    );
  }, [open, question]);

  async function save() {
    setBusy(true);
    const payload = {
      kind: draft.kind,
      prompt: draft.prompt,
      options: draft.kind === "mcq" ? draft.options.map((option) => option.trim()).filter(Boolean) : [],
      correctIndex: draft.kind === "mcq" ? draft.correctIndex : null,
      points: draft.points,
    };
    const result = question
      ? await updateExamQuestionAction(question.id, examId, { ...payload, approved: draft.approved })
      : await addExamQuestionAction(examId, payload);
    setBusy(false);
    if (!result.ok) return toast.error(result.error);
    toast.success(result.message ?? "Question saved.");
    onOpenChange(false);
    onSaved();
  }

  function setOption(index: number, value: string) {
    setDraft((prev) => ({ ...prev, options: prev.options.map((option, i) => (i === index ? value : option)) }));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{question ? "Review question" : "Add question"}</DialogTitle>
          <DialogDescription>
            {question ? "Approving confirms you checked the wording and the correct answer." : "New questions start as drafts."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type">
              <Select
                value={draft.kind}
                onValueChange={(value) => setDraft((prev) => ({ ...prev, kind: value as ExamQuestionKind }))}
                disabled={Boolean(question)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mcq">Multiple choice</SelectItem>
                  <SelectItem value="structured">Structured</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Points">
              <Input
                inputMode="numeric"
                value={String(draft.points)}
                onChange={(event) => setDraft((prev) => ({ ...prev, points: Number(event.target.value) || 1 }))}
              />
            </Field>
          </div>
          <Field label="Prompt">
            <Textarea rows={3} value={draft.prompt} onChange={(event) => setDraft((prev) => ({ ...prev, prompt: event.target.value }))} />
          </Field>
          {draft.kind === "mcq" && (
            <div className="space-y-2">
              <p className="text-[12px] font-medium">Options — click the circle to mark the correct answer</p>
              {draft.options.map((option, index) => (
                <div key={index} className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={`Mark option ${index + 1} correct`}
                    className={`size-4 shrink-0 rounded-full border ${draft.correctIndex === index ? "border-emerald-600 bg-emerald-600" : "border-border"}`}
                    onClick={() => setDraft((prev) => ({ ...prev, correctIndex: index }))}
                  />
                  <Input value={option} onChange={(event) => setOption(index, event.target.value)} placeholder={`Option ${index + 1}`} />
                </div>
              ))}
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setDraft((prev) => ({ ...prev, options: [...prev.options, ""].slice(0, 6) }))}
                  disabled={draft.options.length >= 6}
                >
                  Add option
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      options: prev.options.slice(0, Math.max(2, prev.options.length - 1)),
                      correctIndex: Math.min(prev.correctIndex, Math.max(0, prev.options.length - 2)),
                    }))
                  }
                  disabled={draft.options.length <= 2}
                >
                  Remove last
                </Button>
              </div>
            </div>
          )}
          {draft.kind === "structured" && (
            <p className="text-[12px] text-muted-foreground">Structured answers are never auto-graded; a lecturer reviews them.</p>
          )}
          <div className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
            <span className="text-[13px]">Approve this question</span>
            <Switch
              checked={draft.approved}
              onCheckedChange={(checked) => setDraft((prev) => ({ ...prev, approved: checked }))}
              aria-label="Approve question"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy || draft.prompt.trim().length < 5}>
            {busy ? "Saving…" : question ? "Save question" : "Add question"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

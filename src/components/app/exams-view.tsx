"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, Plus } from "lucide-react";
import { toast } from "sonner";
import type { ExamListRow } from "@/server/services/exams";
import { timeAgo } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Alert, Field } from "@/components/ui/alert";
import { Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { createExamAction } from "@/server/actions/exams";

const STATUS_VARIANT = { draft: "muted", published: "success", closed: "warning" } as const;

export function ExamsView({
  rows,
  canManage,
  isStudent,
  cohorts,
}: {
  rows: ExamListRow[];
  canManage: boolean;
  isStudent: boolean;
  cohorts: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [duration, setDuration] = React.useState("60");
  const [cohortId, setCohortId] = React.useState("all");
  const [instructions, setInstructions] = React.useState("");

  async function create() {
    setBusy(true);
    const result = await createExamAction({
      title,
      durationMinutes: Number(duration) || 60,
      cohortId: cohortId === "all" ? null : cohortId,
      instructions,
    });
    setBusy(false);
    if (!result.ok) return toast.error(result.error);
    toast.success(result.message ?? "Exam draft created.");
    setOpen(false);
    router.push(`/app/exams/${result.data?.id ?? ""}`);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Alert variant="info">
        <span>
          AI can draft questions, but every question must be approved by a lecturer before publishing. Integrity signals
          (tab switches, focus loss, pasting) are recorded for human review only — they never lower a score automatically.
        </span>
      </Alert>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-muted-foreground">
          {canManage ? "Draft, approve, publish and review exams." : "Published exams for your cohort."}
        </p>
        {canManage && (
          <Button onClick={() => setOpen(true)}>
            <Plus className="size-4" /> New exam
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Exams</CardTitle>
          <CardDescription>
            {isStudent ? "Your exams and result slips." : "Timed multiple-choice and structured exams."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <EmptyState
              title="No exams yet"
              description={canManage ? "Create an exam, add or generate questions, then publish." : "Your lecturers have not published an exam for your cohort yet."}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Exam</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Questions</TableHead>
                  <TableHead>Duration</TableHead>
                  {canManage ? <TableHead>Attempts</TableHead> : <TableHead>Your attempt</TableHead>}
                  <TableHead className="text-right">Opened</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.exam.id}>
                    <TableCell>
                      <Link href={`/app/exams/${row.exam.id}`} className="font-medium underline-offset-4 hover:underline">
                        {row.exam.title}
                      </Link>
                      <p className="text-[12px] text-muted-foreground">{row.exam.durationMinutes} min</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS_VARIANT[row.exam.status]}>{row.exam.status}</Badge>
                    </TableCell>
                    <TableCell className="text-[12px]">
                      {canManage ? `${row.approvedQuestions}/${row.totalQuestions} approved` : `${row.approvedQuestions} approved`}
                    </TableCell>
                    <TableCell className="text-[12px]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3.5" /> {row.exam.durationMinutes}m
                      </span>
                    </TableCell>
                    <TableCell className="text-[12px]">
                      {canManage ? (
                        <span>
                          {row.attemptCount} attempt{row.attemptCount === 1 ? "" : "s"}
                          {row.pendingReview ? ` · ${row.pendingReview} to review` : ""}
                        </span>
                      ) : row.myAttempt ? (
                        row.myAttempt.submittedAt ? (
                          <Link href={`/app/exams/attempts/${row.myAttempt.id}`} className="underline-offset-4 hover:underline">
                            {row.myAttempt.reviewStatus === "reviewed" ? `Result ${row.myAttempt.finalScore}/${row.myAttempt.totalPoints}` : "Submitted"}
                          </Link>
                        ) : (
                          <Badge variant="warning">in progress</Badge>
                        )
                      ) : (
                        <span className="text-muted-foreground">Not started</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right text-[12px] text-muted-foreground">
                      {timeAgo(row.exam.publishedAt ?? row.exam.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New exam</DialogTitle>
            <DialogDescription>Start with a draft. Students never see drafts.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Title">
              <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Data structures — midterm" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Duration (minutes)">
                <Input inputMode="numeric" value={duration} onChange={(event) => setDuration(event.target.value)} />
              </Field>
              <Field label="Cohort">
                <Select value={cohortId} onValueChange={setCohortId}>
                  <SelectTrigger>
                    <SelectValue placeholder="All students" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All students</SelectItem>
                    {cohorts.map((cohort) => (
                      <SelectItem key={cohort.id} value={cohort.id}>
                        {cohort.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <Field label="Instructions (optional)">
              <Textarea
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
                rows={3}
                placeholder="Answer all questions. One attempt only."
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={create} disabled={busy || title.trim().length < 3}>
              {busy ? "Creating…" : "Create draft"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

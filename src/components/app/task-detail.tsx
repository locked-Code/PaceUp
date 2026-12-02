"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckSquare, Clock, MessageSquare, Send, Trash2, Pencil, ShieldCheck } from "lucide-react";
import type { Comment, Task, TaskStatus } from "@/lib/types";
import type { ProjectBundle } from "@/server/services/projects";
import { formatDate, formatDateTime, isOverdue, relativeDayLabel, timeAgo, toDateInput, toTimeInput } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/alert";
import { Progress, Checkbox, Separator } from "@/components/ui/controls";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { UserAvatar } from "@/components/ui/avatar";
import { PresenceAvatar } from "@/components/app/presence-avatar";
import { Badge } from "@/components/ui/badge";
import { PriorityBadge, TaskStatusBadge } from "@/components/app/status-badges";
import {
  addTaskCommentAction,
  deleteTaskAction,
  listTaskCommentsAction,
  reviewTaskAction,
  setTaskStatusAction,
  submitTaskAction,
  toggleChecklistAction,
  extendTaskAction,
  requestTaskExtensionAction,
} from "@/server/actions/projects";
import { enqueueChange } from "@/lib/offline-queue";
import { ScheduleWindow } from "@/components/app/countdown";

const MANUAL_STATUSES = ["backlog", "ready", "in_progress", "blocked", "cancelled"] as const;

export function TaskDetailDialog({
  open,
  onOpenChange,
  project,
  task,
  members,
  capabilities,
  currentUserId,
  onEdit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: ProjectBundle["project"];
  task: Task | null;
  members: ProjectBundle["members"];
  capabilities: ProjectBundle["capabilities"];
  currentUserId: string;
  onEdit: (task: Task) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [comments, setComments] = React.useState<(Comment & { authorName: string })[]>([]);
  const [commentDraft, setCommentDraft] = React.useState("");
  const [submitNote, setSubmitNote] = React.useState("");
  const [showSubmit, setShowSubmit] = React.useState(false);
  const [reviewDecision, setReviewDecision] = React.useState<"approved" | "changes_requested" | "rejected">("approved");
  const [reviewComments, setReviewComments] = React.useState("");
  const [blockReason, setBlockReason] = React.useState("");
  const [showBlock, setShowBlock] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [extendOpen, setExtendOpen] = React.useState(false);
  const [extendDate, setExtendDate] = React.useState("");
  const [extendTime, setExtendTime] = React.useState("17:00");
  const [extendReason, setExtendReason] = React.useState("");
  const [offlineStatus, setOfflineStatus] = React.useState<TaskStatus | null>(null);
  const [offlineChecks, setOfflineChecks] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    setOfflineStatus(null);
    setOfflineChecks({});
  }, [task?.id, open]);

  React.useEffect(() => {
    setShowSubmit(false);
    setShowBlock(false);
    setSubmitNote("");
    setReviewComments("");
    setBlockReason("");
    setCommentDraft("");
    setConfirmDelete(false);
    setExtendOpen(false);
    setExtendReason("");
    if (task) {
      setExtendDate(toDateInput(task.dueDate));
      setExtendTime(toTimeInput(task.dueDate) || "17:00");
    }
  }, [task?.id, open]);

  React.useEffect(() => {
    if (!open || !task) return;
    let cancelled = false;
    (async () => {
      const result = await listTaskCommentsAction(project.id, task.id);
      if (!cancelled && result.ok) setComments(result.data ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, task?.id, project.id]);

  if (!task) return null;
  const activeTask = task;
  const currentStatus = offlineStatus ?? task.status;

  const canEdit = capabilities.includes("task.edit");
  const canAssign = capabilities.includes("task.assign");
  const canReview = capabilities.includes("task.review");
  const canDelete = capabilities.includes("task.delete");
  const isAssignee = task.assigneeIds.includes(currentUserId);
  const editable = canEdit && (isAssignee || canAssign);
  const assignees = task.assigneeIds
    .map((id) => members.find((m) => m.userId === id)?.user)
    .filter((u): u is NonNullable<typeof u> => Boolean(u));
  const late = isOverdue(task.dueDate, currentStatus);

  async function run(key: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    setBusy(key);
    let result: { ok: boolean; error?: string; message?: string };
    try {
      result = await fn();
    } catch {
      setBusy(null);
      toast.error("You are offline. This change needs a connection.");
      return;
    }
    setBusy(null);
    if (result.ok) {
      toast.success(result.message ?? "Updated.");
      router.refresh();
    } else {
      toast.error(result.error ?? "Something went wrong.");
    }
  }

  async function changeStatus(status: string) {
    if (status === "blocked") {
      setShowBlock(true);
      return;
    }
    if (!navigator.onLine) {
      setOfflineStatus(status as TaskStatus);
      enqueueChange({ kind: "task.status", projectId: project.id, taskId: activeTask.id, status });
      toast.success("Status saved offline. It uploads when you reconnect.");
      return;
    }
    await run(`status-${status}`, () => setTaskStatusAction(project.id, activeTask.id, { status }));
  }

  async function saveBlock() {
    if (!blockReason.trim()) {
      toast.error("Explain what is blocking the task.");
      return;
    }
    const reason = blockReason.trim();
    if (!navigator.onLine) {
      setOfflineStatus("blocked");
      enqueueChange({ kind: "task.status", projectId: project.id, taskId: activeTask.id, status: "blocked", reason });
      toast.success("Block reason saved offline. It uploads when you reconnect.");
      setShowBlock(false);
      setBlockReason("");
      return;
    }
    await run("status-blocked", () => setTaskStatusAction(project.id, activeTask.id, { status: "blocked", reason }));
    setShowBlock(false);
    setBlockReason("");
  }

  async function toggleItem(itemId: string, done: boolean) {
    if (!navigator.onLine) {
      setOfflineChecks((current) => ({ ...current, [itemId]: done }));
      enqueueChange({ kind: "task.checklist", projectId: project.id, taskId: activeTask.id, itemId, done });
      toast.success("Checklist saved offline. It uploads when you reconnect.");
      return;
    }
    await run(`check-${itemId}`, () => toggleChecklistAction(project.id, activeTask.id, itemId, done));
  }

  async function submitForReview() {
    if (submitNote.trim().length < 3) {
      toast.error("Describe what you completed.");
      return;
    }
    await run("submit", () => submitTaskAction(project.id, activeTask.id, { note: submitNote.trim(), evidenceResourceIds: [] }));
    setShowSubmit(false);
    setSubmitNote("");
  }

  async function review() {
    if (reviewComments.trim().length < 3) {
      toast.error("Add review comments.");
      return;
    }
    await run("review", () =>
      reviewTaskAction(project.id, activeTask.id, { decision: reviewDecision, comments: reviewComments.trim() })
    );
    setReviewComments("");
  }

  async function addComment() {
    if (!commentDraft.trim()) return;
    const body = commentDraft.trim();
    if (!navigator.onLine) {
      enqueueChange({ kind: "task.comment", projectId: project.id, taskId: activeTask.id, body });
      setCommentDraft("");
      toast.success("Comment saved offline. It uploads when you reconnect.");
      return;
    }
    setBusy("comment");
    const result = await addTaskCommentAction(project.id, activeTask.id, body);
    setBusy(null);
    if (result.ok) {
      setCommentDraft("");
      const refreshed = await listTaskCommentsAction(project.id, activeTask.id);
      if (refreshed.ok) setComments(refreshed.data ?? []);
      router.refresh();
    } else {
      toast.error(result.error);
    }
  }

  async function remove() {
    await run("delete", () => deleteTaskAction(project.id, activeTask.id));
    onOpenChange(false);
  }

  const submittedByMe = task.submission?.submittedBy === currentUserId;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <TaskStatusBadge status={currentStatus} />
            <PriorityBadge priority={task.priority} />
            {late && <Badge variant="destructive">Overdue</Badge>}
            {task.status === "submitted" && submittedByMe && <Badge variant="violet">Waiting for review</Badge>}
            {offlineStatus && <Badge variant="warning">Queued offline</Badge>}
          </div>
          <DialogTitle className="text-xl leading-snug">{task.title}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              {formatDateTime(task.startDate)} → {formatDateTime(task.dueDate)}
            </span>
            <ScheduleWindow start={task.startDate} end={task.dueDate} showProgress />
            <span className={late ? "text-red-600 dark:text-red-400" : ""}>{relativeDayLabel(task.dueDate)}</span>
            {task.estimateHours ? <span>{task.estimateHours}h estimate</span> : null}
            <span>{task.progress}% complete</span>
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-4">
          <Progress value={task.progress} className="flex-1" />
          <div className="flex -space-x-1.5">
            {assignees.map((assignee) => (
              <PresenceAvatar key={assignee.id} userId={assignee.id} name={assignee.name} src={assignee.avatarUrl} size={24} className="ring-2 ring-card" />
            ))}
          </div>
        </div>

        {task.status === "blocked" && task.blockedReason && (
          <p className="rounded-[4px] border border-red-500/25 bg-red-500/[0.06] px-3 py-2 text-[12px] text-red-800 dark:text-red-200">
            Blocked: {task.blockedReason}
          </p>
        )}

        {editable && task.status !== "approved" && task.status !== "submitted" && (
          <div className="flex flex-wrap items-center gap-2 rounded-[4px] border border-border bg-muted/30 p-2">
            <span className="text-[11px] font-medium text-muted-foreground">Move to</span>
            <Select value={currentStatus} onValueChange={changeStatus}>
              <SelectTrigger className="h-8 w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MANUAL_STATUSES.map((status) => (
                  <SelectItem key={status} value={status} disabled={status === "cancelled" && !canAssign}>
                    {status === "backlog" ? "Backlog" : status === "ready" ? "Ready" : status === "in_progress" ? "In progress" : status === "blocked" ? "Blocked…" : "Cancel task"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-[11px] text-muted-foreground">
              Submission, review decisions and approvals have their own flow below.
            </span>
          </div>
        )}

        {showBlock && (
          <div className="space-y-2 rounded-[4px] border border-amber-500/30 bg-amber-500/[0.06] p-3">
            <Field label="What is blocking this task?">
              <Textarea value={blockReason} onChange={(e) => setBlockReason(e.target.value)} rows={2} />
            </Field>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setShowBlock(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={saveBlock} loading={busy === "status-blocked"}>
                Mark blocked
              </Button>
            </div>
          </div>
        )}

        {task.description && (
          <div>
            <p className="label-caps">Description</p>
            <p className="mt-1 whitespace-pre-line text-[13px] leading-6 text-foreground/90">{task.description}</p>
          </div>
        )}

        {task.acceptanceCriteria.length > 0 && (
          <div>
            <p className="label-caps">Acceptance criteria</p>
            <ul className="mt-1 space-y-1">
              {task.acceptanceCriteria.map((criterion, index) => (
                <li key={`${criterion}-${index}`} className="flex gap-2 text-[13px]">
                  <span className="mt-2 size-1 shrink-0 rounded-full bg-primary/60" />
                  {criterion}
                </li>
              ))}
            </ul>
          </div>
        )}

        {task.checklist.length > 0 && (
          <div>
            <p className="label-caps">Checklist</p>
            <ul className="mt-1.5 space-y-1.5">
              {task.checklist.map((item) => (
                <li key={item.id} className="flex items-center gap-2 text-[13px]">
                  <Checkbox
                    checked={offlineChecks[item.id] ?? item.done}
                    disabled={!editable || task.status === "approved" || busy === `check-${item.id}`}
                    onCheckedChange={(checked) => toggleItem(item.id, Boolean(checked))}
                  />
                  <span className={(offlineChecks[item.id] ?? item.done) ? "text-muted-foreground line-through" : ""}>
                    {item.text}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {task.submission && (
          <div className="rounded-[4px] border border-violet-500/25 bg-violet-500/[0.05] p-3">
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-violet-800 dark:text-violet-200">
              <Clock className="size-3.5" /> Submitted for review {timeAgo(task.submission.submittedAt)}
            </p>
            <p className="mt-1 text-[12px] text-muted-foreground">by {task.submission.submittedByName}</p>
            <p className="mt-1 whitespace-pre-line text-[13px]">{task.submission.note}</p>
          </div>
        )}

        {task.reviewHistory.length > 0 && (
          <div>
            <p className="label-caps">Review history</p>
            <ul className="mt-1.5 space-y-2">
              {task.reviewHistory.map((review, index) => (
                <li key={`${review.reviewedAt}-${index}`} className="rounded-[4px] border border-border p-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <Badge variant={review.decision === "approved" ? "success" : review.decision === "rejected" ? "destructive" : "warning"}>
                      {review.decision === "approved" ? "Approved" : review.decision === "rejected" ? "Rejected" : "Changes requested"}
                    </Badge>
                    <span className="font-medium">{review.reviewerName}</span>
                    <span className="text-muted-foreground">{formatDateTime(review.reviewedAt)}</span>
                  </div>
                  <p className="mt-1 text-[12px] text-foreground/90">{review.comments}</p>
                </li>
              ))}
            </ul>
          </div>
        )}

        {editable && (isAssignee || canAssign) && task.status !== "submitted" && task.status !== "approved" && (
          <div className="rounded-[4px] border border-border p-3">
            {!showSubmit ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] text-muted-foreground">
                  Finished? Submit for review. A reviewer other than you must approve it.
                </p>
                <Button size="sm" onClick={() => setShowSubmit(true)}>
                  <Send /> Submit for review
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <Field label="What did you complete?" hint="Include links or context reviewers need.">
                  <Textarea value={submitNote} onChange={(e) => setSubmitNote(e.target.value)} rows={2} />
                </Field>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setShowSubmit(false)}>
                    Cancel
                  </Button>
                  <Button size="sm" onClick={submitForReview} loading={busy === "submit"}>
                    Submit
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {task.status === "submitted" && canReview && !submittedByMe && (
          <div className="rounded-[4px] border border-primary/25 bg-primary/[0.04] p-3">
            <p className="flex items-center gap-1.5 text-[12px] font-semibold">
              <ShieldCheck className="size-3.5 text-primary" /> Review this submission
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-[180px_1fr]">
              <Select value={reviewDecision} onValueChange={(v) => setReviewDecision(v as typeof reviewDecision)}>
                <SelectTrigger className="h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="approved">Approve</SelectItem>
                  <SelectItem value="changes_requested">Request changes</SelectItem>
                  <SelectItem value="rejected">Reject</SelectItem>
                </SelectContent>
              </Select>
              <Textarea
                value={reviewComments}
                onChange={(e) => setReviewComments(e.target.value)}
                placeholder="Explain your decision (required)"
                rows={2}
              />
            </div>
            <Button size="sm" className="mt-2" onClick={review} loading={busy === "review"}>
              Record decision
            </Button>
            <p className="mt-1.5 text-[10px] text-muted-foreground">
              Approvals are recorded with reviewer name and time. PaceUp never auto-approves work.
            </p>
          </div>
        )}

        {task.status === "submitted" && submittedByMe && (
          <p className="text-[12px] text-muted-foreground">
            Your submission is waiting for a reviewer. You cannot review your own work.
          </p>
        )}

        <Separator />

        <div>
          <p className="flex items-center gap-1.5 text-[12px] font-semibold">
            <MessageSquare className="size-3.5" /> Comments ({comments.length})
          </p>
          <ul className="mt-2 space-y-2.5">
            {comments.map((comment) => (
              <li key={comment.id} className="flex gap-2">
                <UserAvatar name={comment.authorName} size={24} />
                <div className="min-w-0 flex-1 rounded-[4px] border border-border bg-muted/25 px-2.5 py-1.5">
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span className="font-medium text-foreground">{comment.authorName}</span>
                    <span>{timeAgo(comment.createdAt)}</span>
                  </div>
                  <p className="whitespace-pre-line text-[12px] leading-5">{comment.body}</p>
                </div>
              </li>
            ))}
            {comments.length === 0 && <li className="text-[12px] text-muted-foreground">No comments yet.</li>}
          </ul>
          {capabilities.includes("chat.post") && (
            <div className="mt-2 flex gap-2">
              <Textarea
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="Write a comment…"
                rows={2}
                className="min-h-[38px]"
              />
              <Button size="icon" onClick={addComment} loading={busy === "comment"} aria-label="Post comment">
                <Send />
              </Button>
            </div>
          )}
        </div>

        <DialogFooter className="flex-wrap">
          <div className="mr-auto flex flex-wrap gap-2">
            {canEdit && task.status !== "approved" && (
              <Button variant="outline" size="sm" onClick={() => onEdit(task)}>
                <Pencil /> Edit
              </Button>
            )}
            {canEdit && task.status !== "approved" && (isAssignee || canAssign) && (
              <Button variant="outline" size="sm" onClick={() => setExtendOpen(true)}>
                <Clock /> {canAssign ? "Move deadline" : "Request more time"}
              </Button>
            )}
            {canDelete && task.status !== "approved" && (
              <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setConfirmDelete(true)}>
                <Trash2 /> Delete
              </Button>
            )}
            {task.status === "approved" && (
              <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <CheckSquare className="size-3.5" /> Approved tasks are locked as history.
              </span>
            )}
          </div>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>

        <Dialog open={extendOpen} onOpenChange={setExtendOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>{canAssign ? "Move the deadline" : "Request more time"}</DialogTitle>
              <DialogDescription>
                {canAssign
                  ? "The change is recorded in the audit trail and every assignee is notified. You can move the deadline either way."
                  : "Your request goes to the task creator and the leader. The deadline only changes when they approve it."}
              </DialogDescription>
            </DialogHeader>
            {task.extensionRequest && (
              <p className="rounded-[4px] border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-700 dark:text-amber-300">
                {task.extensionRequest.requestedByName} already asked for {formatDateTime(task.extensionRequest.dueDate)}:{" "}
                {task.extensionRequest.reason}
              </p>
            )}
            <div className="space-y-3">
              <Field label="Deadline">
                <div className="flex gap-1.5">
                  <Input type="date" value={extendDate} onChange={(e) => setExtendDate(e.target.value)} />
                  <Input type="time" value={extendTime} onChange={(e) => setExtendTime(e.target.value)} className="w-28" />
                </div>
              </Field>
              <Field label="Reason" required>
                <Textarea
                  value={extendReason}
                  onChange={(e) => setExtendReason(e.target.value)}
                  placeholder="What changed, and why does the date move?"
                  rows={3}
                  maxLength={500}
                />
              </Field>
              {task.extensions?.length ? (
                <div className="rounded-md border border-border bg-muted/40 p-2 text-[11px] text-muted-foreground">
                  Moved {task.extensions.length} time{task.extensions.length === 1 ? "" : "s"} before. Latest:{" "}
                  {formatDateTime(task.extensions[task.extensions.length - 1].to)}
                </div>
              ) : null}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setExtendOpen(false)} disabled={busy === "extend"}>
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  setBusy("extend");
                  const payload = { dueDate: extendDate, dueTime: extendTime, reason: extendReason.trim() };
                  const result = canAssign
                    ? await extendTaskAction(project.id, task.id, payload)
                    : await requestTaskExtensionAction(project.id, task.id, payload);
                  setBusy(null);
                  if (!result.ok) {
                    toast.error(result.error);
                    return;
                  }
                  toast.success(result.message ?? "Saved.");
                  setExtendOpen(false);
                  router.refresh();
                }}
                loading={busy === "extend"}
                disabled={extendReason.trim().length < 5 || !extendDate}
              >
                {canAssign ? "Move deadline" : "Send request"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Delete this task?</DialogTitle>
              <DialogDescription>
                “{task.title}” and its comments will be removed. Approved tasks cannot be deleted.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmDelete(false)}>
                Keep
              </Button>
              <Button variant="destructive" onClick={remove} loading={busy === "delete"}>
                Delete task
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}

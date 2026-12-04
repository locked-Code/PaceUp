import type { z } from "zod";
import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { capabilitiesForMember } from "@/lib/permissions";
import { emitToProject } from "@/lib/realtime";
import { notify } from "@/lib/notify";
import { findAssigneeConflicts, taskProgress, toIsoStamp, validateTaskSchedule } from "@/lib/scheduling";
import { nowIso, formatDateTime } from "@/lib/utils";
import type {
  Batch,
  Comment,
  Phase,
  Project,
  ProjectMember,
  Task,
  TaskReview,
  TaskStatus,
  User,
} from "@/lib/types";
import { taskInputSchema, submissionSchema, reviewSchema } from "@/lib/validators";
import { logAudit, requireProjectAccess } from "@/server/access";
import { assertTaskLimit, getEntitlements } from "@/server/entitlements";
import { logActivity } from "./projects";

type TaskInput = z.infer<typeof taskInputSchema>;
type SubmissionInput = z.infer<typeof submissionSchema>;
type ReviewInput = z.infer<typeof reviewSchema>;

export interface TaskConflict {
  userId: string;
  name: string;
  taskId: string;
  taskTitle: string;
}

async function getProjectOwner(project: Project): Promise<User> {
  const owner = await getStore().collection<User>("users").get(project.ownerId);
  if (!owner) throw new AppError("Project owner account not found.", { status: 409 });
  return owner;
}

async function assertTaskCapacity(project: Project): Promise<void> {
  const owner = await getProjectOwner(project);
  const ctx = await getEntitlements(owner);
  const count = await getStore().collection<Task>("tasks").find({ where: { projectId: project.id } });
  assertTaskLimit(ctx, count.length);
}

function taskWindow(input: TaskInput) {
  return {
    startDate: toIsoStamp(input.startDate, input.startTime),
    dueDate: toIsoStamp(input.dueDate, input.dueTime),
  };
}

/** Work can only happen inside the task window: not before start, not after expiry. */
export function assertTaskOpen(task: Pick<Task, "startDate" | "dueDate" | "status">): void {
  if (task.status === "approved" || task.status === "cancelled") return;
  const now = Date.now();
  const start = new Date(task.startDate).getTime();
  const end = new Date(task.dueDate).getTime();
  if (!Number.isNaN(start) && now < start) {
    throw new AppError(`This task opens ${formatDateTime(task.startDate)}.`, { status: 409, code: "task_not_started" });
  }
  if (!Number.isNaN(end) && now > end) {
    throw new AppError(`This task expired ${formatDateTime(task.dueDate)} — it can no longer be worked on. Ask the creator for more time.`, {
      status: 409,
      code: "task_expired",
    });
  }
}

async function loadContainers(project: Project, input: TaskInput) {
  const db = getStore();
  const window = taskWindow(input);
  const [phase, batch] = await Promise.all([
    db.collection<Phase>("phases").get(input.phaseId),
    db.collection<Batch>("batches").get(input.batchId),
  ]);
  if (!phase || phase.projectId !== project.id) throw new AppError("Phase not found in this project.", { status: 422 });
  if (!batch || batch.projectId !== project.id) throw new AppError("Batch not found in this project.", { status: 422 });
  if (batch.phaseId !== phase.id) throw new AppError("The chosen batch does not belong to the chosen phase.", { status: 422 });
  const scheduleError = validateTaskSchedule(
    { startDate: window.startDate, endDate: window.dueDate },
    { startDate: batch.startDate, endDate: batch.endDate },
    { startDate: phase.startDate, endDate: phase.endDate },
    { startDate: project.startDate, endDate: project.endDate }
  );
  if (scheduleError) throw new AppError(scheduleError, { status: 422 });
  return { phase, batch, window };
}

async function assertAssignees(projectId: string, assigneeIds: string[]): Promise<void> {
  const members = await getStore()
    .collection<ProjectMember>("project_members")
    .find({ where: { projectId, status: "active" } });
  const byId = new Map(members.map((m) => [m.userId, m]));
  for (const id of assigneeIds) {
    if (!byId.has(id)) throw new AppError("Every assignee must be an active project member.", { status: 422 });
  }
}

async function assertDependencies(projectId: string, ids: string[], selfId?: string): Promise<void> {
  if (!ids.length) return;
  const tasks = await getStore().collection<Task>("tasks").find({ where: { projectId } });
  const known = new Set(tasks.map((t) => t.id));
  for (const id of ids) {
    if (id === selfId) throw new AppError("A task cannot depend on itself.", { status: 422 });
    if (!known.has(id)) throw new AppError("A dependency does not belong to this project.", { status: 422 });
  }
}

async function conflictsFor(projectId: string, candidate: Task) {
  const tasks = await getStore().collection<Task>("tasks").find({ where: { projectId } });
  const conflicting = findAssigneeConflicts(
    { id: candidate.id, startDate: candidate.startDate, endDate: candidate.dueDate, assigneeIds: candidate.assigneeIds, parallel: candidate.parallel },
    tasks
  );
  const users = await getStore().collection<User>("users").find();
  const byId = new Map(users.map((u) => [u.id, u]));
  const out: TaskConflict[] = [];
  for (const task of conflicting) {
    for (const id of task.assigneeIds) {
      if (!candidate.assigneeIds.includes(id)) continue;
      if (out.some((c) => c.userId === id && c.taskId === task.id)) continue;
      out.push({ userId: id, name: byId.get(id)?.name ?? "Teammate", taskId: task.id, taskTitle: task.title });
    }
  }
  return out;
}

export async function createTask(
  user: User,
  projectId: string,
  input: TaskInput
): Promise<{ task: Task; conflicts: TaskConflict[] }> {
  const { project } = await requireProjectAccess(projectId, user, "task.create");
  await assertTaskCapacity(project);
  const { window } = await loadContainers(project, input);
  await assertAssignees(projectId, input.assigneeIds);
  await assertDependencies(projectId, input.dependencies);

  const now = nowIso();
  const task: Task = {
    id: crypto.randomUUID(),
    projectId,
    phaseId: input.phaseId,
    batchId: input.batchId,
    title: input.title,
    description: input.description,
    acceptanceCriteria: input.acceptanceCriteria,
    priority: input.priority,
    status: "backlog",
    startDate: window.startDate,
    dueDate: window.dueDate,
    estimateHours: input.estimateHours ?? null,
    dependencies: input.dependencies,
    assigneeIds: input.assigneeIds,
    checklist: input.checklist,
    attachmentIds: input.attachmentIds,
    parallel: input.parallel,
    createdBy: user.id,
    blockedReason: null,
    submission: null,
    review: null,
    reviewHistory: [],
    completedAt: null,
    progress: taskProgress({ status: "backlog", checklist: input.checklist }),
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<Task>("tasks").insert(task);

  const conflicts = await conflictsFor(projectId, task);
  for (const assignee of input.assigneeIds) {
    if (assignee === user.id) continue;
    await notify({
      userId: assignee,
      type: "task_assigned",
      title: "New task assigned",
      body: `${user.name} assigned you “${task.title}”.`,
      projectId,
      phaseId: task.phaseId,
      batchId: task.batchId,
      taskId: task.id,
      actorId: user.id,
      href: `/app/projects/${projectId}?task=${task.id}`,
      dedupeKey: `task-assigned:${task.id}:${assignee}`,
    });
  }
  await logActivity({
    projectId,
    actor: user,
    type: "task.created",
    summary: `${user.name} created task “${task.title}” with ${input.assigneeIds.length} assignee(s).`,
    targetType: "task",
    targetId: task.id,
  });
  emitToProject(projectId, "task", task);
  return { task, conflicts };
}

export async function updateTask(
  user: User,
  projectId: string,
  taskId: string,
  input: TaskInput
): Promise<{ task: Task; conflicts: TaskConflict[] }> {
  const { project, membership } = await requireProjectAccess(projectId, user, "task.edit");
  const db = getStore();
  const existing = await db.collection<Task>("tasks").get(taskId);
  if (!existing || existing.projectId !== projectId) throw new AppError("Task not found.", { status: 404 });
  if (existing.status === "approved") {
    throw new AppError("Approved tasks are locked as history. Reopen it through a reviewer decision first.", {
      status: 409,
    });
  }
  const caps = capabilitiesForMember(membership);
  if (membership.role === "contributor" && !existing.assigneeIds.includes(user.id)) {
    throw new AppError("You can only edit tasks assigned to you.", { status: 403 });
  }
  if (!caps.has("task.assign") && input.assigneeIds.join(",") !== existing.assigneeIds.join(",")) {
    throw new AppError("Your role cannot change task assignees.", { status: 403 });
  }
  const { window } = await loadContainers(project, input);
  await assertAssignees(projectId, input.assigneeIds);
  await assertDependencies(projectId, input.dependencies, taskId);

  const updated = (await db.collection<Task>("tasks").update(taskId, {
    phaseId: input.phaseId,
    batchId: input.batchId,
    title: input.title,
    description: input.description,
    acceptanceCriteria: input.acceptanceCriteria,
    priority: input.priority,
    startDate: window.startDate,
    dueDate: window.dueDate,
    estimateHours: input.estimateHours ?? null,
    dependencies: input.dependencies,
    assigneeIds: input.assigneeIds,
    checklist: input.checklist,
    attachmentIds: input.attachmentIds,
    parallel: input.parallel,
    progress: taskProgress({ status: existing.status, checklist: input.checklist }),
    updatedAt: nowIso(),
  }))!;

  const added = input.assigneeIds.filter((id) => !existing.assigneeIds.includes(id));
  for (const assignee of added) {
    await notify({
      userId: assignee,
      type: "task_assigned",
      title: "You were added to a task",
      body: `${user.name} added you to “${updated.title}”.`,
      projectId,
      taskId: updated.id,
      actorId: user.id,
      href: `/app/projects/${projectId}?task=${taskId}`,
      dedupeKey: `task-assigned:${taskId}:${assignee}:${nowIso()}`,
    });
  }

  const conflicts = await conflictsFor(projectId, updated);
  await logActivity({
    projectId,
    actor: user,
    type: "task.updated",
    summary: `${user.name} updated task “${updated.title}”.`,
    targetType: "task",
    targetId: taskId,
  });
  emitToProject(projectId, "task", updated);
  return { task: updated, conflicts };
}

export async function setTaskStatus(
  user: User,
  projectId: string,
  taskId: string,
  status: Exclude<TaskStatus, "submitted" | "changes_requested" | "approved">,
  reason?: string
): Promise<Task> {
  const { membership } = await requireProjectAccess(projectId, user, "task.edit");
  const db = getStore();
  const task = await db.collection<Task>("tasks").get(taskId);
  if (!task || task.projectId !== projectId) throw new AppError("Task not found.", { status: 404 });
  if (task.status === "approved") throw new AppError("Approved tasks are locked.", { status: 409 });

  const caps = capabilitiesForMember(membership);
  const isAssignee = task.assigneeIds.includes(user.id);
  if (membership.role === "contributor" && !isAssignee) {
    throw new AppError("You can only update tasks assigned to you.", { status: 403 });
  }
  if (status === "cancelled" && !caps.has("task.assign")) {
    throw new AppError("Only leads, reviewers, managers or the owner can cancel a task.", { status: 403 });
  }
  if (status === "blocked" && !reason?.trim()) {
    throw new AppError("Explain what is blocking the task.", { status: 422 });
  }
  if (status === "ready" || status === "in_progress") assertTaskOpen(task);

  const updated = (await db.collection<Task>("tasks").update(taskId, {
    status,
    blockedReason: status === "blocked" ? reason!.trim() : null,
    progress: taskProgress({ status, checklist: task.checklist }),
    updatedAt: nowIso(),
  }))!;
  await logActivity({
    projectId,
    actor: user,
    type: "task.status",
    summary: `${user.name} moved “${task.title}” to ${status.replace(/_/g, " ")}.`,
    targetType: "task",
    targetId: taskId,
    meta: reason ? { reason } : {},
  });
  emitToProject(projectId, "task", updated);
  return updated;
}

export async function toggleChecklistItem(
  user: User,
  projectId: string,
  taskId: string,
  itemId: string,
  done: boolean
): Promise<Task> {
  const { membership } = await requireProjectAccess(projectId, user, "task.edit");
  const db = getStore();
  const task = await db.collection<Task>("tasks").get(taskId);
  if (!task || task.projectId !== projectId) throw new AppError("Task not found.", { status: 404 });
  if (task.status === "approved") throw new AppError("Approved tasks are locked.", { status: 409 });
  if (membership.role === "contributor" && !task.assigneeIds.includes(user.id)) {
    throw new AppError("You can only update tasks assigned to you.", { status: 403 });
  }
  const checklist = task.checklist.map((item) => (item.id === itemId ? { ...item, done } : item));
  const status = task.status === "backlog" && checklist.some((c) => c.done) ? "in_progress" : task.status;
  const updated = (await db.collection<Task>("tasks").update(taskId, {
    checklist,
    status,
    progress: taskProgress({ status, checklist }),
    updatedAt: nowIso(),
  }))!;
  emitToProject(projectId, "task", updated);
  return updated;
}

export async function submitTask(user: User, projectId: string, taskId: string, input: SubmissionInput): Promise<Task> {
  const { membership } = await requireProjectAccess(projectId, user, "task.edit");
  const db = getStore();
  const task = await db.collection<Task>("tasks").get(taskId);
  if (!task || task.projectId !== projectId) throw new AppError("Task not found.", { status: 404 });
  if (task.status === "approved") throw new AppError("This task is already approved.", { status: 409 });
  if (task.status === "submitted") throw new AppError("This task is already awaiting review.", { status: 409 });
  const isAssignee = task.assigneeIds.includes(user.id);
  const caps = capabilitiesForMember(membership);
  if (!isAssignee && !caps.has("task.assign")) {
    throw new AppError("Only an assignee or a lead can submit this task.", { status: 403 });
  }
  assertTaskOpen(task);
  if (input.evidenceResourceIds.length) {
    const resources = await db.collection("resources").find({ where: { projectId } });
    const ids = new Set(resources.map((r) => (r as { id: string }).id));
    if (input.evidenceResourceIds.some((id) => !ids.has(id))) {
      throw new AppError("Evidence must reference resources in this project.", { status: 422 });
    }
  }

  const updated = (await db.collection<Task>("tasks").update(taskId, {
    status: "submitted",
    submission: {
      submittedBy: user.id,
      submittedByName: user.name,
      note: input.note,
      evidenceResourceIds: input.evidenceResourceIds,
      submittedAt: nowIso(),
    },
    progress: 95,
    updatedAt: nowIso(),
  }))!;

  const members = await db.collection<ProjectMember>("project_members").find({ where: { projectId, status: "active" } });
  const reviewers = members.filter((m) => ["owner", "manager", "lead", "reviewer"].includes(m.role));
  for (const reviewer of reviewers) {
    if (reviewer.userId === user.id) continue;
    await notify({
      userId: reviewer.userId,
      type: "task_submitted",
      title: "Task ready for review",
      body: `${user.name} submitted “${updated.title}”.`,
      projectId,
      taskId,
      actorId: user.id,
      href: `/app/projects/${projectId}?task=${taskId}`,
      dedupeKey: `task-submitted:${taskId}:${updated.submission?.submittedAt}`,
    });
  }
  await logActivity({
    projectId,
    actor: user,
    type: "task.submitted",
    summary: `${user.name} submitted “${updated.title}” for review.`,
    targetType: "task",
    targetId: taskId,
  });
  emitToProject(projectId, "task", updated);
  return updated;
}

export async function reviewTask(user: User, projectId: string, taskId: string, input: ReviewInput): Promise<Task> {
  await requireProjectAccess(projectId, user, "task.review");
  const db = getStore();
  const task = await db.collection<Task>("tasks").get(taskId);
  if (!task || task.projectId !== projectId) throw new AppError("Task not found.", { status: 404 });
  if (task.status !== "submitted") throw new AppError("Only submitted tasks can be reviewed.", { status: 409 });
  if (task.submission?.submittedBy === user.id) {
    throw new AppError("You cannot review your own submission. Ask another reviewer.", { status: 403 });
  }

  const review: TaskReview = {
    reviewerId: user.id,
    reviewerName: user.name,
    decision: input.decision,
    comments: input.comments,
    reviewedAt: nowIso(),
  };
  const approved = input.decision === "approved";
  const updated = (await db.collection<Task>("tasks").update(taskId, {
    status: approved ? "approved" : "changes_requested",
    review,
    reviewHistory: [...task.reviewHistory, review],
    completedAt: approved ? nowIso() : null,
    progress: approved ? 100 : taskProgress({ status: "changes_requested", checklist: task.checklist }),
    updatedAt: nowIso(),
  }))!;

  const recipients = new Set([...task.assigneeIds, task.createdBy]);
  for (const id of recipients) {
    if (id === user.id) continue;
    await notify({
      userId: id,
      type: "task_reviewed",
      title: approved ? "Task approved" : "Changes requested",
      body: `${user.name} ${approved ? "approved" : "requested changes on"} “${updated.title}”.`,
      projectId,
      taskId,
      actorId: user.id,
      href: `/app/projects/${projectId}?task=${taskId}`,
      dedupeKey: `task-reviewed:${taskId}:${review.reviewedAt}:${id}`,
    });
  }
  await logActivity({
    projectId,
    actor: user,
    type: "task.reviewed",
    summary: `${user.name} ${approved ? "approved" : "requested changes on"} “${updated.title}”.`,
    targetType: "task",
    targetId: taskId,
    meta: { decision: input.decision },
  });
  await logAudit({
    actor: user,
    action: `task.${input.decision}`,
    targetType: "task",
    targetId: taskId,
    meta: { projectId },
  });
  emitToProject(projectId, "task", updated);
  return updated;
}

export async function addTaskComment(user: User, projectId: string, taskId: string, body: string): Promise<Comment> {
  await requireProjectAccess(projectId, user, "chat.post");
  const text = body.trim();
  if (!text) throw new AppError("Write a comment first.", { status: 422 });
  if (text.length > 5000) throw new AppError("Comments are limited to 5000 characters.", { status: 422 });
  const db = getStore();
  const task = await db.collection<Task>("tasks").get(taskId);
  if (!task || task.projectId !== projectId) throw new AppError("Task not found.", { status: 404 });
  const now = nowIso();
  const comment: Comment = {
    id: crypto.randomUUID(),
    projectId,
    taskId,
    parentId: null,
    authorId: user.id,
    body: text,
    mentions: [],
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<Comment>("comments").insert(comment);
  const recipients = new Set([...task.assigneeIds, task.createdBy]);
  for (const id of recipients) {
    if (id === user.id) continue;
    await notify({
      userId: id,
      type: "mention",
      title: "New comment on a task",
      body: `${user.name} commented on “${task.title}”.`,
      projectId,
      taskId,
      actorId: user.id,
      href: `/app/projects/${projectId}?task=${taskId}`,
      dedupeKey: `task-comment:${taskId}:${id}:${Math.floor(Date.now() / 600000)}`,
    });
  }
  emitToProject(projectId, "comment", comment);
  return comment;
}

export async function listTaskComments(projectId: string, taskId: string): Promise<(Comment & { authorName: string })[]> {
  const db = getStore();
  const comments = await db
    .collection<Comment>("comments")
    .find({ where: { projectId, taskId }, orderBy: { field: "createdAt", direction: "asc" }, limit: 200 });
  if (!comments.length) return [];
  const users = await db.collection<User>("users").find();
  const byId = new Map(users.map((u) => [u.id, u]));
  return comments.map((c) => ({ ...c, authorName: byId.get(c.authorId)?.name ?? "Member" }));
}

export async function deleteTask(user: User, projectId: string, taskId: string): Promise<void> {
  await requireProjectAccess(projectId, user, "task.delete");
  const db = getStore();
  const task = await db.collection<Task>("tasks").get(taskId);
  if (!task || task.projectId !== projectId) throw new AppError("Task not found.", { status: 404 });
  if (task.status === "approved") {
    throw new AppError("Approved tasks are retained as project history and cannot be deleted.", { status: 409 });
  }
  const comments = await db.collection<Comment>("comments").find({ where: { projectId, taskId } });
  for (const comment of comments) await db.collection<Comment>("comments").remove(comment.id);
  await db.collection<Task>("tasks").remove(taskId);
  await logAudit({ actor: user, action: "task.delete", targetType: "task", targetId: taskId, meta: { projectId } });
  await logActivity({
    projectId,
    actor: user,
    type: "task.deleted",
    summary: `${user.name} deleted task “${task.title}”.`,
    targetType: "task",
    targetId: taskId,
  });
  emitToProject(projectId, "task.deleted", { id: taskId });
}

export async function requestTaskExtension(
  user: User,
  projectId: string,
  taskId: string,
  input: { dueDate: string; dueTime?: string; reason: string }
): Promise<Task> {
  const { project } = await requireProjectAccess(projectId, user, "task.edit");
  const db = getStore();
  const task = await db.collection<Task>("tasks").get(taskId);
  if (!task || task.projectId !== projectId) throw new AppError("Task not found.", { status: 404 });
  if (task.status === "approved" || task.status === "cancelled") {
    throw new AppError("Closed tasks cannot request more time.", { status: 409 });
  }
  if (!task.assigneeIds.includes(user.id)) {
    throw new AppError("Only an assignee can request more time for this task.", { status: 403 });
  }
  const reason = input.reason.trim();
  if (reason.length < 5) throw new AppError("Explain why you need more time.", { status: 422 });
  const wanted = toIsoStamp(input.dueDate, input.dueTime ?? "23:59");
  if (wanted <= task.startDate) throw new AppError("The requested deadline must be after the task start.", { status: 422 });

  const updated = (await db.collection<Task>("tasks").update(taskId, {
    extensionRequest: {
      requestedBy: user.id,
      requestedByName: user.name,
      dueDate: wanted,
      reason,
      at: nowIso(),
    },
    updatedAt: nowIso(),
  }))!;

  const [phase, batch] = await Promise.all([
    db.collection<Phase>("phases").get(task.phaseId),
    db.collection<Batch>("batches").get(task.batchId),
  ]);
  const approvers = new Set(
    [task.createdBy, phase?.responsibleId ?? project.ownerId, batch?.responsibleId ?? null].filter(
      (id): id is string => Boolean(id)
    )
  );
  for (const approver of approvers) {
    if (approver === user.id) continue;
    await notify({
      userId: approver,
      type: "deadline",
      title: "Extension requested",
      body: `${user.name} asked for more time on “${task.title}” until ${formatDateTime(wanted)}: ${reason.slice(0, 160)}`,
      projectId,
      taskId,
      actorId: user.id,
      href: `/app/projects/${projectId}?task=${taskId}`,
      dedupeKey: `ext-req:${taskId}:${user.id}:${wanted}`,
    });
  }
  await logActivity({
    projectId,
    actor: user,
    type: "task.extension_requested",
    summary: `${user.name} requested more time for “${task.title}” until ${formatDateTime(wanted)}.`,
    targetType: "task",
    targetId: taskId,
  });
  emitToProject(projectId, "task", updated);
  return updated;
}

export async function extendTaskDeadline(
  user: User,
  projectId: string,
  taskId: string,
  input: { dueDate: string; dueTime?: string; reason: string }
): Promise<Task> {
  const { project, membership } = await requireProjectAccess(projectId, user, "task.edit");
  const db = getStore();
  const task = await db.collection<Task>("tasks").get(taskId);
  if (!task || task.projectId !== projectId) throw new AppError("Task not found.", { status: 404 });
  if (task.status === "approved") throw new AppError("Approved tasks are locked as history.", { status: 409 });
  const caps = capabilitiesForMember(membership);
  if (membership.role === "contributor" && !task.assigneeIds.includes(user.id)) {
    throw new AppError("You can only extend tasks assigned to you.", { status: 403 });
  }
  if (!task.assigneeIds.includes(user.id) && !caps.has("task.assign")) {
    throw new AppError("Only an assignee or a lead can extend this deadline.", { status: 403 });
  }
  const reason = input.reason.trim();
  if (reason.length < 5) throw new AppError("Explain why the deadline moves.", { status: 422 });
  const newDue = toIsoStamp(input.dueDate, input.dueTime ?? "23:59");
  if (newDue <= task.startDate) throw new AppError("The new deadline must be after the task start date.", { status: 422 });

  const batch = await db.collection<Batch>("batches").get(task.batchId);
  const phase = await db.collection<Phase>("phases").get(task.phaseId);
  if (!batch || !phase) throw new AppError("The task's batch or phase no longer exists.", { status: 409 });
  const problem = validateTaskSchedule(
    { startDate: task.startDate, endDate: newDue },
    batch,
    phase,
    project
  );
  if (problem) throw new AppError(problem, { status: 422 });

  const extensions = [
    ...(task.extensions ?? []),
    { extendedBy: user.id, from: task.dueDate, to: newDue, reason, at: nowIso() },
  ].slice(-20);
  const updated = (await db.collection<Task>("tasks").update(taskId, {
    dueDate: newDue,
    extensions,
    extensionRequest: null,
    expiryNotifiedAt: null,
    updatedAt: nowIso(),
  }))!;
  for (const assignee of task.assigneeIds) {
    await notify({
      userId: assignee,
      type: "deadline",
      title: "A deadline moved",
      body: `${user.name} moved “${task.title}” to ${formatDateTime(newDue)}. Reason: ${reason.slice(0, 160)}`,
      projectId,
      taskId,
      actorId: user.id,
      href: `/app/projects/${projectId}?task=${taskId}`,
      dedupeKey: `extension:${taskId}:${updated.updatedAt}`,
    });
  }
  await logAudit({
    actor: user,
    action: "task.extend_deadline",
    targetType: "task",
    targetId: taskId,
    meta: { projectId, from: task.dueDate, to: newDue, reason },
  });
  await logActivity({
    projectId,
    actor: user,
    type: "task.extended",
    summary: `${user.name} moved “${task.title}” to ${formatDateTime(newDue)}: ${reason.slice(0, 100)}`,
    targetType: "task",
    targetId: taskId,
  });
  emitToProject(projectId, "task", updated);
  return updated;
}

import { getStore } from "@/lib/db";
import { notify } from "@/lib/notify";
import { formatDateTime, nowIso } from "@/lib/utils";
import type { Batch, Phase, Project, Task } from "@/lib/types";

function closed(status: string): boolean {
  return status === "completed" || status === "approved" || status === "cancelled";
}

async function notifyExpired(input: {
  userIds: (string | null | undefined)[];
  type: "deadline";
  title: string;
  body: string;
  projectId: string;
  href: string;
  dedupeKey: string;
  actorId?: string;
  taskId?: string;
}) {
  const seen = new Set<string>();
  for (const userId of input.userIds) {
    if (!userId || seen.has(userId)) continue;
    seen.add(userId);
    await notify({
      userId,
      type: input.type,
      title: input.title,
      body: input.body,
      projectId: input.projectId,
      taskId: input.taskId,
      actorId: input.actorId,
      href: input.href,
      dedupeKey: `${input.dedupeKey}:${userId}`,
    });
  }
}

/**
 * Marks overdue windows as notified and tells the creator plus the responsible
 * leader that the item was not completed in time. Runs on project reads, so an
 * item is only ever reported once (guarded by `expiryNotifiedAt`).
 */
export async function sweepExpired(
  project: Project,
  phases: Phase[],
  batches: Batch[],
  tasks: Task[]
): Promise<void> {
  const db = getStore();
  const now = Date.now();
  const nowStamp = nowIso();
  const leaderForPhase = new Map(phases.map((p) => [p.id, p.responsibleId ?? project.ownerId]));
  const leaderForBatch = new Map(batches.map((b) => [b.id, b.responsibleId ?? null]));

  for (const task of tasks) {
    if (task.expiryNotifiedAt || closed(task.status)) continue;
    if (new Date(task.dueDate).getTime() >= now) continue;
    const phaseLeader = leaderForPhase.get(task.phaseId) ?? project.ownerId;
    const batchLeader = leaderForBatch.get(task.batchId) ?? phaseLeader;
    await db.collection<Task>("tasks").update(task.id, { expiryNotifiedAt: nowStamp, updatedAt: nowStamp });
    task.expiryNotifiedAt = nowStamp;
    await notifyExpired({
      userIds: [task.createdBy, phaseLeader, batchLeader],
      type: "deadline",
      title: "Task expired without completion",
      body: `“${task.title}” was due ${formatDateTime(task.dueDate)} and was not completed. It is now locked — the creator or leader can extend its deadline.`,
      projectId: project.id,
      taskId: task.id,
      href: `/app/projects/${project.id}?task=${task.id}`,
      dedupeKey: `expired:task:${task.id}`,
    });
  }

  for (const batch of batches) {
    if (batch.expiryNotifiedAt || closed(batch.status)) continue;
    if (new Date(batch.endDate).getTime() >= now) continue;
    const phaseLeader = leaderForPhase.get(batch.phaseId) ?? project.ownerId;
    await db.collection<Batch>("batches").update(batch.id, { expiryNotifiedAt: nowStamp, updatedAt: nowStamp });
    batch.expiryNotifiedAt = nowStamp;
    await notifyExpired({
      userIds: [project.ownerId, phaseLeader, batch.responsibleId],
      type: "deadline",
      title: "Batch window closed",
      body: `“${batch.title}” ended ${formatDateTime(batch.endDate)} without being marked complete.`,
      projectId: project.id,
      href: `/app/projects/${project.id}?tab=plan`,
      dedupeKey: `expired:batch:${batch.id}`,
    });
  }

  for (const phase of phases) {
    if (phase.expiryNotifiedAt || closed(phase.status)) continue;
    if (new Date(phase.endDate).getTime() >= now) continue;
    await db.collection<Phase>("phases").update(phase.id, { expiryNotifiedAt: nowStamp, updatedAt: nowStamp });
    phase.expiryNotifiedAt = nowStamp;
    await notifyExpired({
      userIds: [project.ownerId, phase.responsibleId],
      type: "deadline",
      title: "Phase window closed",
      body: `“${phase.title}” ended ${formatDateTime(phase.endDate)} without being marked complete.`,
      projectId: project.id,
      href: `/app/projects/${project.id}?tab=plan`,
      dedupeKey: `expired:phase:${phase.id}`,
    });
  }
}

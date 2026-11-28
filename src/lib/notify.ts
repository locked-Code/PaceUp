import { getStore } from "@/lib/db";
import { nowIso } from "@/lib/utils";
import { emitToUser, emitToProject } from "./realtime";
import type { ActivityEvent, Notification, NotificationType } from "@/lib/types";

interface NotifyInput {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string;
  projectId?: string | null;
  phaseId?: string | null;
  batchId?: string | null;
  taskId?: string | null;
  actorId?: string | null;
  href?: string | null;
  dedupeKey?: string | null;
}

export async function notify(input: NotifyInput): Promise<Notification | null> {
  const db = getStore();
  const notifications = db.collection<Notification>("notifications");
  if (input.dedupeKey) {
    const recent = await notifications.find({
      where: {
        userId: input.userId,
        dedupeKey: input.dedupeKey,
        createdAt: { op: ">=", value: new Date(Date.now() - 86_400_000).toISOString() },
      },
      limit: 1,
    });
    if (recent.length) return null;
  }
  const now = nowIso();
  const notification: Notification = {
    id: crypto.randomUUID(),
    userId: input.userId,
    type: input.type,
    title: input.title,
    body: input.body,
    projectId: input.projectId ?? null,
    phaseId: input.phaseId ?? null,
    batchId: input.batchId ?? null,
    taskId: input.taskId ?? null,
    actorId: input.actorId ?? null,
    href: input.href ?? null,
    dedupeKey: input.dedupeKey ?? null,
    readAt: null,
    dismissedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await notifications.insert(notification);
  emitToUser(input.userId, "notification", { id: notification.id, type: notification.type, title: notification.title });
  return notification;
}

export async function notifyMany(userIds: string[], input: Omit<NotifyInput, "userId">): Promise<void> {
  const unique = Array.from(new Set(userIds));
  await Promise.all(unique.map((userId) => notify({ ...input, userId })));
}

interface ActivityInput {
  projectId?: string | null;
  actorId?: string | null;
  actorName?: string;
  type: string;
  targetType?: string | null;
  targetId?: string | null;
  summary: string;
  meta?: Record<string, unknown>;
}

export async function logActivity(input: ActivityInput): Promise<ActivityEvent> {
  const now = nowIso();
  const event: ActivityEvent = {
    id: crypto.randomUUID(),
    projectId: input.projectId ?? null,
    actorId: input.actorId ?? null,
    actorName: input.actorName,
    type: input.type,
    targetType: input.targetType ?? null,
    targetId: input.targetId ?? null,
    summary: input.summary,
    meta: input.meta ?? {},
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<ActivityEvent>("activity").insert(event);
  if (event.projectId) {
    emitToProject(event.projectId, "activity", { id: event.id, summary: event.summary });
  }
  return event;
}

import { getStore } from "@/lib/db";
import { notify } from "@/lib/notify";
import type { Task } from "@/lib/types";
import type { Notification } from "@/lib/types";

export async function listNotifications(userId: string, limit = 60): Promise<Notification[]> {
  const rows = await getStore()
    .collection<Notification>("notifications")
    .find({ where: { userId }, orderBy: { field: "createdAt", direction: "desc" }, limit: 120 });
  return rows.filter((n) => !n.dismissedAt).slice(0, limit);
}

export async function unreadNotificationCount(userId: string): Promise<number> {
  const rows = await getStore()
    .collection<Notification>("notifications")
    .find({ where: { userId, readAt: null }, limit: 200 });
  return rows.length;
}

/** Flags overdue assigned tasks once per due date. Never changes status or disciplines anyone. */
export async function flagOverdueDeadlines(userId: string): Promise<void> {
  const tasks = await getStore().collection<Task>("tasks").find();
  const now = Date.now();
  for (const task of tasks) {
    if (!task.assigneeIds?.includes(userId)) continue;
    if (["approved", "cancelled"].includes(task.status)) continue;
    if (new Date(task.dueDate).getTime() >= now) continue;
    await notify({
      userId,
      type: "deadline",
      title: "A task is overdue",
      body: `“${task.title}” passed its deadline. Flagged for attention — this does not affect your standing.`,
      projectId: task.projectId,
      taskId: task.id,
      href: `/app/projects/${task.projectId}?task=${task.id}`,
      dedupeKey: `overdue:${task.id}:${task.dueDate}:${userId}`,
    });
  }
}

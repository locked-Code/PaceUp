import { getStore } from "@/lib/db";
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

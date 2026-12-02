"use server";

import { revalidatePath } from "next/cache";
import { ok, fail, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction } from "@/server/action-utils";
import { getStore } from "@/lib/db";
import { nowIso } from "@/lib/utils";
import type { Notification } from "@/lib/types";
import { listNotifications, unreadNotificationCount } from "@/server/services/notifications";

export async function listNotificationsAction(
  limit = 20
): Promise<ActionResult<{ notifications: Notification[]; unread: number }>> {
  return runAction(async () => {
    const user = await requireUser();
    const safeLimit = Math.min(Math.max(Math.trunc(limit) || 20, 1), 50);
    const [notifications, unread] = await Promise.all([
      listNotifications(user.id, safeLimit),
      unreadNotificationCount(user.id),
    ]);
    return ok({ notifications, unread });
  });
}

export async function markAllNotificationsReadAction(): Promise<ActionResult<{ count: number }>> {
  return runAction(async () => {
    const user = await requireUser();
    const store = getStore();
    const rows = await store
      .collection<Notification>("notifications")
      .find({ where: { userId: user.id, readAt: null }, limit: 200 });
    const now = nowIso();
    let count = 0;
    for (const row of rows) {
      if (row.dismissedAt) continue;
      await store.collection<Notification>("notifications").update(row.id, { readAt: now });
      count += 1;
    }
    if (count) revalidatePath("/app", "layout");
    return ok({ count });
  });
}

export async function markNotificationReadAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const store = getStore();
    const notification = await store.collection<Notification>("notifications").get(id);
    if (!notification || notification.userId !== user.id) return fail("Notification not found.");
    if (!notification.readAt) {
      await store.collection<Notification>("notifications").update(id, { readAt: nowIso() });
      revalidatePath("/app", "layout");
    }
    return ok();
  });
}

"use server";

import { revalidatePath } from "next/cache";
import { ok, fail, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction } from "@/server/action-utils";
import { getStore } from "@/lib/db";
import { nowIso } from "@/lib/utils";
import type { Notification } from "@/lib/types";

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

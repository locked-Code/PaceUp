"use server";

import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/rate-limit";
import { parseWithFields, runAction } from "@/server/action-utils";
import { listUserLogs, logAppEvent } from "@/server/services/app-log";
import type { AppLog } from "@/lib/types";

// Payment and security entries are written only by the server. The browser may
// report interaction-level events, which are display-only and never authorize.
const CLIENT_CATEGORIES = ["click", "navigation", "upload", "download", "offline", "sync", "system"] as const;
const CLIENT_STATUSES = ["info", "started", "queued", "success", "failed"] as const;

const entrySchema = z.object({
  category: z.enum(CLIENT_CATEGORIES),
  action: z.string().min(1).max(80),
  status: z.enum(CLIENT_STATUSES).optional(),
  summary: z.string().min(1).max(300),
  path: z.string().max(200).optional().nullable(),
});

const batchSchema = z.array(entrySchema).max(40);

export async function listMyLogsAction(limit = 30): Promise<ActionResult<{ logs: AppLog[] }>> {
  return runAction(async () => {
    const user = await requireUser();
    const safeLimit = Math.min(Math.max(Math.trunc(limit) || 30, 1), 80);
    const logs = await listUserLogs(user.id, { limit: safeLimit });
    return ok({ logs });
  });
}

export async function recordClientLogsAction(input: unknown): Promise<ActionResult<{ recorded: number }>> {
  return runAction(async () => {
    const user = await requireUser();
    if (!checkRateLimit(`app-log:${user.id}`, 30, 60_000).ok) return ok({ recorded: 0 });
    const entries = parseWithFields(batchSchema, input);
    for (const item of entries) {
      await logAppEvent({
        userId: user.id,
        userEmail: user.email,
        category: item.category,
        action: item.action,
        status: item.status ?? "info",
        summary: item.summary,
        path: item.path ?? null,
      });
    }
    return ok({ recorded: entries.length });
  });
}

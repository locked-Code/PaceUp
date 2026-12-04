"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import {
  acknowledgeSupervisionSession,
  completeSupervisionSession,
  createSupervisionLink,
  endSupervisionLink,
  scheduleSupervisionSession,
} from "@/server/services/supervision";

function refresh() {
  revalidatePath("/app/supervision");
}

export async function createSupervisionLinkAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(
      z.object({
        email: z.string().trim().email("Enter a valid email"),
        projectIds: z.array(z.string().max(64)).max(20).optional(),
        note: z.string().trim().max(300).optional(),
      }),
      input
    );
    await createSupervisionLink(user, data);
    refresh();
    return ok(undefined, "Supervision link created.");
  });
}

export async function endSupervisionLinkAction(linkId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await endSupervisionLink(user, linkId);
    refresh();
    return ok(undefined, "Supervision ended.");
  });
}

export async function scheduleSupervisionSessionAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(
      z.object({
        linkId: z.string().min(1).max(64),
        title: z.string().trim().min(2, "Name the session").max(120),
        agenda: z.string().trim().max(1000).optional(),
        scheduledAt: z.string().min(1),
        durationMinutes: z.coerce.number().int().min(15).max(240).optional(),
      }),
      input
    );
    await scheduleSupervisionSession(user, data);
    refresh();
    return ok(undefined, "Session scheduled.");
  });
}

export async function completeSupervisionSessionAction(sessionId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(
      z.object({ notes: z.string().trim().min(1, "Add notes").max(4000), summary: z.string().trim().max(300).optional() }),
      input
    );
    await completeSupervisionSession(user, sessionId, data);
    refresh();
    return ok(undefined, "Session closed. The supervisee was notified.");
  });
}

export async function acknowledgeSupervisionSessionAction(sessionId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await acknowledgeSupervisionSession(user, sessionId);
    refresh();
    return ok(undefined, "Notes acknowledged.");
  });
}

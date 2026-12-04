"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import {
  markDirectRead,
  postDirectMessage,
  startDirectThread,
} from "@/server/services/direct-messages";
import { messageSchema } from "@/lib/validators";

export async function startDirectThreadAction(input: unknown): Promise<ActionResult<{ threadId: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(
      z.object({
        userId: z.string().min(1).max(64).optional(),
        email: z.string().trim().email().max(200).optional(),
      }),
      input
    );
    if (!data.userId && !data.email) return { ok: false, error: "Choose a member or enter their email." };
    const thread = await startDirectThread(user, data);
    revalidatePath("/app/messages");
    return ok({ threadId: thread.id }, "Conversation ready.");
  });
}

export async function postDirectMessageAction(threadId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(messageSchema, input);
    const message = await postDirectMessage(threadId, user, data);
    revalidatePath(`/app/messages/${threadId}`);
    revalidatePath("/app/messages");
    return ok({ id: message.id });
  });
}

export async function markDirectReadAction(threadId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await markDirectRead(threadId, user);
    return ok(undefined);
  });
}

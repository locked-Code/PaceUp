"use server";

import { revalidatePath } from "next/cache";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import { messageSchema } from "@/lib/validators";
import {
  deleteMessage,
  editMessage,
  markMessagesRead,
  postMessage,
  toggleReaction,
} from "@/server/services/messaging";

function touch(projectId: string) {
  revalidatePath(`/app/projects/${projectId}`);
  revalidatePath("/app/notifications");
}

export async function postMessageAction(
  projectId: string,
  input: unknown
): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(messageSchema, input);
    const message = await postMessage(projectId, user, data);
    touch(projectId);
    return ok({ id: message.id });
  });
}

export async function reactMessageAction(projectId: string, messageId: string, emoji: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await toggleReaction(projectId, user, messageId, emoji);
    touch(projectId);
    return ok(undefined);
  });
}

export async function editMessageAction(projectId: string, messageId: string, body: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await editMessage(projectId, user, messageId, body);
    touch(projectId);
    return ok(undefined, "Message updated.");
  });
}

export async function deleteMessageAction(projectId: string, messageId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await deleteMessage(projectId, user, messageId);
    touch(projectId);
    return ok(undefined, "Message deleted.");
  });
}

export async function markMessagesReadAction(projectId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await markMessagesRead(projectId, user);
    return ok(undefined);
  });
}

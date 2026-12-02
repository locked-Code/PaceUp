"use server";

import { revalidatePath } from "next/cache";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import { discussionResolveSchema, discussionSchema } from "@/lib/validators";
import {
  createDiscussion,
  deleteDiscussion,
  resolveDiscussion,
} from "@/server/services/discussions";

function touch(projectId: string) {
  revalidatePath(`/app/projects/${projectId}`);
}

export async function createDiscussionAction(projectId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(discussionSchema, input);
    const post = await createDiscussion(user, projectId, data);
    touch(projectId);
    return ok({ id: post.id }, data.kind === "objection" ? "Objection recorded with its reason." : "Posted.");
  });
}

export async function resolveDiscussionAction(projectId: string, postId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(discussionResolveSchema, input);
    await resolveDiscussion(user, projectId, postId, data);
    touch(projectId);
    return ok(undefined, data.status === "resolved" ? "Marked resolved." : "Dismissed with a reason.");
  });
}

export async function deleteDiscussionAction(projectId: string, postId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await deleteDiscussion(user, projectId, postId);
    touch(projectId);
    return ok(undefined, "Removed.");
  });
}
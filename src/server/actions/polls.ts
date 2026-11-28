"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import { closePoll, createPoll, votePoll } from "@/server/services/polls";
import type { Poll } from "@/lib/types";

const pollSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(1000).optional(),
  type: z.enum(["single", "multiple"]),
  options: z.array(z.string().trim().max(120)).min(2).max(12),
  closesAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  eligibleRole: z.enum(["all", "owner", "manager", "lead", "reviewer", "contributor", "viewer"]),
  anonymous: z.boolean(),
});

export async function createPollAction(projectId: string, input: unknown): Promise<ActionResult<Poll>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(pollSchema, input);
    const poll = await createPoll(user, projectId, {
      ...data,
      closesAt: data.closesAt ?? null,
      eligibleRole: data.eligibleRole,
    });
    revalidatePath(`/app/projects/${projectId}`);
    return ok(poll, "Poll published.");
  });
}

export async function votePollAction(projectId: string, pollId: string, optionIds: string[]): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await votePoll(user, projectId, pollId, optionIds);
    revalidatePath(`/app/projects/${projectId}`);
    return ok(undefined, "Vote recorded.");
  });
}

export async function closePollAction(projectId: string, pollId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await closePoll(user, projectId, pollId);
    revalidatePath(`/app/projects/${projectId}`);
    return ok(undefined, "Poll closed.");
  });
}

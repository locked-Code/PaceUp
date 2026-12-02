"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { checkRateLimit } from "@/lib/rate-limit";
import { clientIp, getCurrentUser, requireUser } from "@/lib/auth/session";
import { fail, ok, type ActionResult } from "@/lib/errors";
import { parseWithFields, runAction } from "@/server/action-utils";
import { setFeedbackStatus, submitFeedback } from "@/server/services/feedback";

const submissionSchema = z.object({
  kind: z.enum(["feedback", "feature_request"]).default("feedback"),
  rating: z.number().int().min(1).max(5).nullable().default(null),
  answers: z
    .array(z.object({ question: z.string().trim().min(1).max(200), answer: z.string().trim().min(1).max(300) }))
    .max(8)
    .default([]),
  message: z.string().trim().min(4, "Tell us a little more.").max(4000),
});

export async function submitFeedbackAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parseWithFields(submissionSchema, input);
    const user = await getCurrentUser();
    const key = user ? `feedback:user:${user.id}` : `feedback:ip:${await clientIp()}`;
    const limit = checkRateLimit(key, 6, 60 * 60 * 1000);
    if (!limit.ok) return fail("You have sent several notes already. Please try again in an hour.");

    const entry = await submitFeedback(user, {
      kind: data.kind,
      rating: data.rating,
      answers: data.answers,
      message: data.message,
    });
    revalidatePath("/app/feedback");
    return ok({ id: entry.id }, "Thanks — your feedback reached the PaceUp team.");
  });
}

const statusSchema = z.object({
  feedbackId: z.string().min(1),
  status: z.enum(["received", "in_consideration", "thinking", "in_progress", "done", "canceled"]),
  note: z.string().trim().max(1000).default(""),
});

export async function setFeedbackStatusAction(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireUser();
    const data = parseWithFields(statusSchema, input);
    await setFeedbackStatus(actor, data.feedbackId, data.status, data.note);
    revalidatePath("/app/admin/feedback");
    revalidatePath("/app/feedback");
    return ok(undefined, `Feedback marked ${data.status.replace(/_/g, " ")}.`);
  });
}

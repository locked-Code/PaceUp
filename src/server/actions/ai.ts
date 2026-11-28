"use server";

import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import { runAiAssist, type AiResult } from "@/server/services/ai";

const aiInputSchema = z.object({
  projectId: z.string().min(1).optional(),
  prompt: z.string().trim().max(6000).optional(),
});

export async function runAiAction(
  featureId: string,
  input: { projectId?: string; prompt?: string }
): Promise<ActionResult<AiResult>> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = parseWithFields(aiInputSchema, input ?? {});
    const result = await runAiAssist(user, featureId, parsed);
    return ok(result, "Draft generated. Review and edit before using it.");
  });
}

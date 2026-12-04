"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { parse, runAction } from "@/server/action-utils";
import { addLedgerEntry, deleteLedgerEntry, rateProject } from "@/server/services/ledger";

const entrySchema = z.object({
  kind: z.enum(["investment", "expense", "revenue"]),
  amountCents: z.number().int().min(1).max(1_000_000_000_000),
  note: z.string().trim().min(3).max(500),
  occurredAt: z.string().min(4).max(40),
});

const ratingSchema = z.object({
  score: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).nullable().default(null),
});

export async function addLedgerEntryAction(projectId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(entrySchema, input);
    const entry = await addLedgerEntry(user, projectId, data);
    revalidatePath(`/app/projects/${projectId}`);
    return ok({ id: entry.id }, "Entry recorded.");
  });
}

export async function deleteLedgerEntryAction(projectId: string, entryId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await deleteLedgerEntry(user, projectId, entryId);
    revalidatePath(`/app/projects/${projectId}`);
    return ok(undefined, "Entry deleted.");
  });
}

export async function rateProjectAction(projectId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(ratingSchema, input);
    await rateProject(user, projectId, data);
    revalidatePath(`/app/projects/${projectId}`);
    return ok(undefined, "Rating saved.");
  });
}

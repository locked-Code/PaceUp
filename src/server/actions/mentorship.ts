"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { parse, runAction } from "@/server/action-utils";
import {
  addMentorshipCheckIn,
  createMentorship,
  setMentorshipStatus,
} from "@/server/services/mentorship";

const createSchema = z.object({
  mentorId: z.string().min(1),
  menteeId: z.string().min(1),
  focus: z.string().trim().min(3).max(200),
  goals: z.array(z.string().max(160)).max(8).default([]),
});

const checkInSchema = z.object({
  note: z.string().trim().min(3).max(2000),
  rating: z.number().int().min(1).max(5).nullable().default(null),
});

const statusSchema = z.enum(["active", "paused", "completed"]);

export async function createMentorshipAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(createSchema, input);
    const mentorship = await createMentorship(user, data);
    revalidatePath("/app/organization");
    return ok({ id: mentorship.id });
  });
}

export async function addMentorshipCheckInAction(mentorshipId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(checkInSchema, input);
    await addMentorshipCheckIn(user, mentorshipId, data);
    revalidatePath("/app/organization");
    return ok(undefined, "Check-in saved.");
  });
}

export async function setMentorshipStatusAction(mentorshipId: string, status: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = parse(statusSchema, status);
    await setMentorshipStatus(user, mentorshipId, parsed);
    revalidatePath("/app/organization");
    return ok(undefined, "Mentorship updated.");
  });
}

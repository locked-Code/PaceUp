"use server";

import { revalidatePath } from "next/cache";
import { ok, fail, type ActionResult } from "@/lib/errors";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import { joinSettingsSchema } from "@/lib/validators";
import {
  joinProjectByCode,
  joinProjectByToken,
  previewProjectJoinByCode,
  rotateJoinToken,
  rotateProjectJoinCode,
  updateJoinSettings,
  type JoinPreview,
  type ProjectJoinCode,
} from "@/server/services/join";

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

export async function joinProjectAction(token: string): Promise<ActionResult<{ projectId: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const project = await joinProjectByToken(user, token);
    revalidatePath("/app");
    revalidatePath("/app/projects");
    revalidatePath(`/app/projects/${project.id}`);
    return ok({ projectId: project.id }, `You joined “${project.title}”.`);
  });
}

export async function previewJoinCodeAction(
  code: string
): Promise<ActionResult<{ preview: JoinPreview }>> {
  return runAction(async () => {
    const rate = checkRateLimit(`join-code-preview:${normalizeCode(code)}`, 20, 15 * 60 * 1000);
    if (!rate.ok) return fail("Too many code attempts. Try again in a few minutes.");
    const preview = await previewProjectJoinByCode(normalizeCode(code), null);
    if (!preview) return fail("That code is not valid or has expired.");
    return ok({ preview });
  });
}

export async function joinProjectByCodeAction(code: string): Promise<ActionResult<{ projectId: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const rate = checkRateLimit(`join-code:${user.id}`, 10, 15 * 60 * 1000);
    if (!rate.ok) return fail("Too many join attempts. Try again in a few minutes.");
    const project = await joinProjectByCode(user, normalizeCode(code));
    revalidatePath("/app");
    revalidatePath("/app/projects");
    revalidatePath(`/app/projects/${project.id}`);
    return ok({ projectId: project.id }, `You joined “${project.title}”.`);
  });
}

export async function updateJoinSettingsAction(projectId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(joinSettingsSchema, input);
    await updateJoinSettings(user, projectId, data);
    revalidatePath(`/app/projects/${projectId}`);
    return ok(undefined, "Join settings saved.");
  });
}

export async function rotateJoinTokenAction(projectId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await rotateJoinToken(user, projectId);
    revalidatePath(`/app/projects/${projectId}`);
    return ok(undefined, "QR code rotated. The old code no longer works.");
  });
}

export async function rotateProjectJoinCodeAction(projectId: string): Promise<ActionResult<ProjectJoinCode>> {
  return runAction(async () => {
    const user = await requireUser();
    const result = await rotateProjectJoinCode(user, projectId);
    revalidatePath(`/app/projects/${projectId}`);
    return ok(result, "Join code created. Share the 8 characters.");
  });
}

export type { JoinPreview, ProjectJoinCode };
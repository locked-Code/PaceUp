"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/db";
import { PASSCODE_TICKET_COOKIE } from "@/lib/constants";
import { AppError, fail, ok, type ActionResult } from "@/lib/errors";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { passcodeTicketCookieOptions, signPasscodeTicket } from "@/lib/auth/jwt";
import { requireUser } from "@/lib/auth/session";
import { passcodeSchema, passcodeVerifySchema } from "@/lib/validators";
import { parse, runAction } from "@/server/action-utils";
import { logAudit, requireProjectAccess } from "@/server/access";
import type { Project } from "@/lib/types";
import { nowIso } from "@/lib/utils";

const FIFTEEN_MIN = 15 * 60 * 1000;

function limit(key: string, count: number, message: string) {
  const result = checkRateLimit(key, count, FIFTEEN_MIN);
  if (!result.ok) {
    throw new AppError(`${message} Try again in ${Math.ceil(result.retryAfterMs / 1000)} seconds.`, {
      status: 429,
      code: "rate_limited",
    });
  }
}

function ticketCookie(projectId: string) {
  return { ...passcodeTicketCookieOptions(), name: `${PASSCODE_TICKET_COOKIE}_${projectId}` };
}

export async function setProjectPasscodeAction(input: {
  projectId: string;
  passcode: string;
  confirm: string;
}): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await requireUser();
    limit(`project-passcode-set:${user.id}`, 8, "Too many passcode attempts.");
    await requireProjectAccess(input.projectId, user, "project.edit");
    const data = parse(passcodeSchema, { passcode: input.passcode, confirm: input.confirm });
    await getStore()
      .collection<Project>("projects")
      .update(input.projectId, {
        passcodeHash: await hashPassword(data.passcode),
        passcodeSetAt: nowIso(),
        updatedAt: nowIso(),
      });
    const store = await cookies();
    store.set({
      ...ticketCookie(input.projectId),
      value: await signPasscodeTicket({ sub: user.id, scope: "project", projectId: input.projectId }),
    });
    await logAudit({
      actor: user,
      action: "project.passcode_set",
      targetType: "project",
      targetId: input.projectId,
    });
    revalidatePath(`/app/projects/${input.projectId}`);
    return ok(undefined, "Project passcode set. It is required to open this project.");
  });
}

export async function removeProjectPasscodeAction(input: {
  projectId: string;
}): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await requireUser();
    limit(`project-passcode-remove:${user.id}`, 8, "Too many passcode attempts.");
    const access = await requireProjectAccess(input.projectId, user, "project.edit");
    if (!access.project.passcodeHash) return fail("This project has no passcode.");
    await getStore()
      .collection<Project>("projects")
      .update(input.projectId, { passcodeHash: null, passcodeSetAt: null, updatedAt: nowIso() });
    const store = await cookies();
    store.set({ ...ticketCookie(input.projectId), value: "", maxAge: 0 });
    await logAudit({
      actor: user,
      action: "project.passcode_removed",
      targetType: "project",
      targetId: input.projectId,
    });
    revalidatePath(`/app/projects/${input.projectId}`);
    return ok(undefined, "Project passcode removed.");
  });
}

export async function verifyProjectPasscodeAction(input: {
  projectId: string;
  passcode: string;
}): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const user = await requireUser();
    limit(`project-passcode-try:${user.id}:${input.projectId}`, 10, "Too many incorrect passcodes.");
    const access = await requireProjectAccess(input.projectId, user, "project.view");
    if (!access.project.passcodeHash) return ok(undefined);
    const data = parse(passcodeVerifySchema, { passcode: input.passcode });
    const valid = await verifyPassword(data.passcode, access.project.passcodeHash);
    if (!valid) return fail("That passcode is not correct.");
    const store = await cookies();
    store.set({
      ...ticketCookie(input.projectId),
      value: await signPasscodeTicket({ sub: user.id, scope: "project", projectId: input.projectId }),
    });
    revalidatePath(`/app/projects/${input.projectId}`);
    return ok(undefined, "Project unlocked for this session.");
  });
}

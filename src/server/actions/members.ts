"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import { inviteSchema, memberUpdateSchema } from "@/lib/validators";
import {
  inviteMember,
  listMyInvitations,
  resolveMembershipAppeal,
  respondInvitation,
  revokeInvitation,
  searchInvitee,
  submitMembershipAppeal,
  updateMember,
} from "@/server/services/members";
import type { Invitation, ProjectMember, ProjectRole } from "@/lib/types";

function touch(projectId: string) {
  revalidatePath(`/app/projects/${projectId}`);
  revalidatePath("/app/invitations");
  revalidatePath("/app");
}

export async function inviteMemberAction(projectId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(inviteSchema, input);
    await inviteMember(user, projectId, data);
    touch(projectId);
    return ok(undefined, "Invitation sent.");
  });
}

export async function searchInviteeAction(
  projectId: string,
  email: string
): Promise<ActionResult<{ id: string; name: string; email: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = parseWithFields(z.object({ email: z.string().trim().email("Enter a valid email.") }), { email });
    const found = await searchInvitee(user, projectId, parsed.email);
    return ok(found);
  });
}

export async function respondInvitationAction(
  invitationId: string,
  accept: boolean
): Promise<ActionResult<{ invitation: Invitation }>> {
  return runAction(async () => {
    const user = await requireUser();
    const invitation = await respondInvitation(user, invitationId, accept);
    revalidatePath("/app");
    revalidatePath("/app/invitations");
    return ok({ invitation }, accept ? "You joined the project." : "Invitation declined.");
  });
}

export async function revokeInvitationAction(projectId: string, invitationId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await revokeInvitation(user, projectId, invitationId);
    touch(projectId);
    return ok(undefined, "Invitation revoked.");
  });
}

export async function updateMemberAction(
  projectId: string,
  memberId: string,
  input: unknown
): Promise<ActionResult<{ member: ProjectMember }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(memberUpdateSchema, input);
    const member = await updateMember(user, projectId, memberId, {
      action: data.action,
      role: data.role as ProjectRole | undefined,
      reason: data.reason,
      reasons: data.reasons,
      note: data.note,
    });
    touch(projectId);
    return ok({ member }, "Member updated.");
  });
}

export async function submitAppealAction(projectId: string, message: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await submitMembershipAppeal(projectId, user, message);
    return ok(undefined, "Appeal submitted. A project manager will review it.");
  });
}

export async function resolveAppealAction(projectId: string, memberId: string, accept: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await resolveMembershipAppeal(user, projectId, memberId, accept);
    touch(projectId);
    return ok(undefined, accept ? "Appeal accepted — member restored." : "Appeal rejected.");
  });
}

export async function listInvitationsForMeAction(): Promise<ActionResult<Awaited<ReturnType<typeof listMyInvitations>>>> {
  return runAction(async () => {
    const user = await requireUser();
    const invitations = await listMyInvitations(user);
    return ok(invitations);
  });
}

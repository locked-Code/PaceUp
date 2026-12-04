"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import {
  acceptInstitutionInvite,
  approveInstitutionMember,
  assignCohortToProject,
  awardBadge,
  createCohort,
  createInstitution,
  declineInstitutionMember,
  deleteCohort,
  inviteInstitutionMembers,
  randomGroupCohort,
  revokeInstitutionInvite,
  setInstitutionMemberKind,
  setMemberGroup,
  updateInstitutionSettings,
} from "@/server/services/institutions";

function refresh() {
  revalidatePath("/app/institution");
  revalidatePath("/app");
}

const emailList = z.array(z.string().trim().email().max(200)).min(1).max(500);

export async function createInstitutionAction(input: unknown): Promise<ActionResult<{ orgId: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(
      z.object({
        name: z.string().trim().min(2, "Name your institution").max(120),
        studentLimit: z.coerce.number().int().min(1).max(50_000).default(500),
        verifiedDomain: z.string().trim().max(120).optional().nullable(),
        matricules: z.array(z.string().trim().max(40)).max(5_000).optional(),
      }),
      input
    );
    const org = await createInstitution(user, data);
    refresh();
    return ok({ orgId: org.id }, "Institution workspace created. Billing is pending until the plan is activated.");
  });
}

export async function updateInstitutionSettingsAction(orgId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(
      z.object({
        name: z.string().trim().min(2).max(120).optional(),
        joinPolicy: z.enum(["auto", "approval"]).optional(),
        studentLimit: z.coerce.number().int().min(1).max(50_000).optional(),
        verifiedDomain: z.string().trim().max(120).nullable().optional(),
        matricules: z.array(z.string().trim().max(40)).max(5_000).optional(),
        logoDataUrl: z
          .string()
          .max(400_000, "Logo is too large — use a smaller image")
          .refine((v) => !v || /^data:image\/(png|jpeg|webp);base64,/i.test(v), "Upload a PNG, JPEG or WebP image")
          .nullable()
          .optional(),
      }),
      input
    );
    await updateInstitutionSettings(user, orgId, data);
    refresh();
    return ok(undefined, "Institution settings saved.");
  });
}

export async function createCohortAction(orgId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(
      z.object({
        name: z.string().trim().min(2, "Name the cohort").max(80),
        term: z.string().trim().max(40).optional(),
        description: z.string().trim().max(500).optional(),
      }),
      input
    );
    await createCohort(user, orgId, data);
    refresh();
    return ok(undefined, "Cohort created.");
  });
}

export async function deleteCohortAction(orgId: string, cohortId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await deleteCohort(user, orgId, cohortId);
    refresh();
    return ok(undefined, "Cohort deleted. Students keep their accounts.");
  });
}

export async function randomGroupAction(orgId: string, cohortId: string, input: unknown): Promise<ActionResult<{ groups: number; placed: number }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(
      z.object({
        size: z.coerce.number().int().min(2).max(50).default(4),
        mode: z.enum(["fill", "all"]).default("fill"),
      }),
      input
    );
    const result = await randomGroupCohort(user, orgId, cohortId, data);
    refresh();
    return ok(result, `${result.placed} student${result.placed === 1 ? "" : "s"} placed into ${result.groups} random group${result.groups === 1 ? "" : "s"}.`);
  });
}

export async function setMemberGroupAction(orgId: string, memberId: string, groupId: string | null): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await setMemberGroup(user, orgId, memberId, groupId);
    refresh();
    return ok(undefined, "Student moved.");
  });
}

export async function inviteInstitutionMembersAction(orgId: string, input: unknown): Promise<ActionResult<{ invited: number; skipped: number }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(
      z.object({
        emails: emailList,
        kind: z.enum(["student", "lecturer"]).default("student"),
        cohortId: z.string().max(64).optional().nullable(),
      }),
      input
    );
    const result = await inviteInstitutionMembers(user, orgId, data);
    refresh();
    return ok(result, `${result.invited} invitation${result.invited === 1 ? "" : "s"} queued${result.skipped ? `, ${result.skipped} skipped` : ""}.`);
  });
}

export async function revokeInviteAction(orgId: string, inviteId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await revokeInstitutionInvite(user, orgId, inviteId);
    refresh();
    return ok(undefined, "Invitation revoked.");
  });
}

export async function acceptInstitutionInviteAction(token: string): Promise<ActionResult<{ orgId: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const org = await acceptInstitutionInvite(user, token);
    revalidatePath("/app/institution");
    revalidatePath("/app");
    return ok({ orgId: org.id }, `You joined ${org.name}.`);
  });
}

export async function approveMemberAction(orgId: string, memberId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await approveInstitutionMember(user, orgId, memberId);
    refresh();
    return ok(undefined, "Member approved.");
  });
}

export async function declineMemberAction(orgId: string, memberId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await declineInstitutionMember(user, orgId, memberId);
    refresh();
    return ok(undefined, "Request declined.");
  });
}

export async function setMemberKindAction(orgId: string, memberId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(
      z.object({ kind: z.enum(["student", "lecturer", "staff"]), cohortId: z.string().max(64).optional().nullable() }),
      input
    );
    await setInstitutionMemberKind(user, orgId, memberId, data);
    refresh();
    return ok(undefined, "Member type updated.");
  });
}

export async function awardBadgeAction(orgId: string, memberId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(
      z.object({ label: z.string().trim().min(1, "Name the badge").max(40), note: z.string().trim().max(200).optional() }),
      input
    );
    await awardBadge(user, orgId, memberId, data);
    refresh();
    return ok(undefined, "Badge awarded.");
  });
}

export async function assignCohortAction(orgId: string, input: unknown): Promise<ActionResult<{ added: number }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(
      z.object({ projectId: z.string().min(1).max(64), cohortId: z.string().min(1).max(64) }),
      input
    );
    const result = await assignCohortToProject(user, orgId, data);
    refresh();
    return ok(result, `${result.added} student${result.added === 1 ? "" : "s"} added to the project.`);
  });
}

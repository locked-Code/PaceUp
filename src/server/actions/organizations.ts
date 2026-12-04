"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import {
  createOrganization,
  orgPricing,
  quoteOrganization,
  joinOrganization,
  previewOrganizationJoin,
  removeOrganizationMember,
  rotateOrganizationJoinCode,
  setOrganizationMemberRole,
  updateOrganizationConfig,
  updateOrganizationProfile,
} from "@/server/services/organizations";

export async function quoteOrganizationAction(input: {
  seats: number;
  projects: number;
  storageGb: number;
  aiPerMonth: number;
}): Promise<ActionResult<{ monthlyCents: number; discountPct: number; floorCents: number; belowFloor: boolean }>> {
  return runAction(async () => {
    await requireUser();
    const pricing = await orgPricing();
    if (!pricing) return { ok: false, error: "Organization pricing is not configured." };
    const parsed = parseWithFields(
      z.object({
        seats: z.coerce.number().int().min(1).max(50_000),
        projects: z.coerce.number().int().min(1).max(1_000_000),
        storageGb: z.coerce.number().min(0).max(1_000_000),
        aiPerMonth: z.coerce.number().int().min(0).max(10_000_000),
      }),
      input
    );
    const quote = quoteOrganization(parsed, pricing);
    return ok({
      monthlyCents: quote.monthlyCents,
      discountPct: quote.discountPct,
      floorCents: quote.floorCents,
      belowFloor: quote.belowFloor,
    });
  });
}

const configSchema = z.object({
  name: z.string().trim().min(2).max(120),
  seats: z.coerce.number().int().min(1).max(50_000),
  projects: z.coerce.number().int().min(1).max(1_000_000),
  storageGb: z.coerce.number().min(0).max(1_000_000),
  aiPerMonth: z.coerce.number().int().min(0).max(10_000_000),
  verifiedDomain: z.string().trim().max(120).optional().nullable(),
  matricules: z.array(z.string().trim().max(40)).max(500).optional(),
});

export async function createOrganizationAction(input: unknown): Promise<ActionResult<{ orgId: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(configSchema, input);
    const org = await createOrganization(user, data);
    revalidatePath("/app/organization");
    return ok({ orgId: org.id }, "Organization created. Complete payment to activate the plan.");
  });
}

export async function updateOrganizationConfigAction(orgId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(configSchema.omit({ name: true, verifiedDomain: true, matricules: true }), input);
    await updateOrganizationConfig(user, orgId, data);
    revalidatePath("/app/organization");
    return ok(undefined, "Plan configuration saved. It applies from the next billing period.");
  });
}

export async function updateOrganizationProfileAction(orgId: string, input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(
      z.object({
        name: z.string().trim().min(2).max(120).optional(),
        verifiedDomain: z.string().trim().max(120).nullable().optional(),
        matricules: z.array(z.string().trim().max(40)).max(500).optional(),
        labels: z
          .object({
            member: z.string().trim().min(1).max(40),
            supervisor: z.string().trim().min(1).max(40),
            teamLead: z.string().trim().min(1).max(40),
            project: z.string().trim().min(1).max(40),
          })
          .optional(),
        logoDataUrl: z
          .string()
          .max(400_000, "Logo is too large — use a smaller image")
          .refine((v) => !v || /^data:image\/(png|jpeg|webp);base64,/i.test(v), "Upload a PNG, JPEG or WebP image")
          .nullable()
          .optional(),
      }),
      input
    );
    await updateOrganizationProfile(user, orgId, data);
    revalidatePath("/app/organization");
    return ok(undefined, "Organization updated.");
  });
}

export async function rotateOrganizationJoinCodeAction(orgId: string): Promise<ActionResult<{ code: string; expiresAt: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const code = await rotateOrganizationJoinCode(user, orgId);
    revalidatePath("/app/organization");
    return ok(code, "New join code created. It expires in 7 days.");
  });
}

export async function previewOrganizationJoinAction(code: string): Promise<ActionResult<{ name: string; memberCount: number }>> {
  return runAction(async () => {
    const found = await previewOrganizationJoin(code);
    if (!found) return { ok: false, error: "That code is not valid or has expired." };
    return ok({ name: found.org.name, memberCount: found.memberCount });
  });
}

export async function joinOrganizationAction(code: string, matricule?: string): Promise<ActionResult<{ orgId: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = parseWithFields(
      z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8}$/), matricule: z.string().trim().max(40).optional() }),
      { code, matricule: matricule || undefined }
    );
    const { org, pending } = await joinOrganization(user, parsed.code, parsed.matricule);
    revalidatePath("/app");
    revalidatePath("/app/organization");
    revalidatePath("/app/institution");
    return ok(
      { orgId: org.id },
      pending
        ? `Request sent to ${org.name}. A lecturer will approve it before you get access.`
        : `You joined ${org.name}.`
    );
  });
}

export async function setOrganizationMemberRoleAction(
  orgId: string,
  memberId: string,
  role: "admin" | "supervisor" | "member",
  title?: string
): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await setOrganizationMemberRole(user, orgId, memberId, role, title);
    revalidatePath("/app/organization");
    return ok(undefined, "Member role updated.");
  });
}

export async function removeOrganizationMemberAction(
  orgId: string,
  memberId: string,
  input: { reasons: string[]; note: string }
): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await removeOrganizationMember(user, orgId, memberId, input);
    revalidatePath("/app/organization");
    return ok(undefined, "Member removed. The seat is free again and the reason is on their record.");
  });
}
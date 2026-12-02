"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ok, type ActionResult } from "@/lib/errors";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { runAction, parseWithFields } from "@/server/action-utils";
import {
  createPortfolioShare,
  createRecommendation,
  recommendTeam,
  requestPortfolioAccess,
  respondPortfolioAccessRequest,
  revokePortfolioShare,
  type CreatedShare,
} from "@/server/services/portfolio";
import type { Recommendation } from "@/lib/types";

const shareSchema = z.object({
  label: z.string().trim().max(80).optional(),
  scope: z.enum(["user", "team", "organization"]).default("user"),
  scopeId: z.string().min(1).nullable().optional(),
  requiresAuth: z.boolean(),
  includeContact: z.boolean(),
  includeDepartures: z.boolean().default(false),
  expiresInDays: z.number().int().min(0).max(365).nullable().optional(),
  hiddenProjectIds: z.array(z.string()).max(200),
});

export async function createPortfolioShareAction(input: unknown): Promise<ActionResult<CreatedShare>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(shareSchema, input);
    const created = await createPortfolioShare(user, {
      label: data.label ?? "Portfolio link",
      scope: data.scope ?? "user",
      scopeId: data.scopeId ?? null,
      requiresAuth: data.requiresAuth,
      includeContact: data.includeContact,
      includeDepartures: data.includeDepartures ?? false,
      expiresInDays: data.expiresInDays ?? null,
      hiddenProjectIds: data.hiddenProjectIds,
    });
    revalidatePath("/app/portfolio");
    return ok(created, "Share link created. Copy it now — the full link is shown only once.");
  });
}

export async function revokePortfolioShareAction(shareId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await revokePortfolioShare(user, shareId);
    revalidatePath("/app/portfolio");
    return ok(undefined, "Share link revoked.");
  });
}

export async function requestPortfolioAccessAction(
  token: string,
  input: { name: string; email: string; message: string }
): Promise<ActionResult> {
  return runAction(async () => {
    const parsed = parseWithFields(
      z.object({
        name: z.string().trim().min(2).max(120),
        email: z.string().trim().email(),
        message: z.string().trim().min(10).max(1000),
      }),
      input
    );
    const viewer = await getCurrentUser();
    await requestPortfolioAccess(token, parsed, viewer);
    return ok(undefined, "Request sent. The portfolio owner will respond.");
  });
}

export async function respondPortfolioAccessRequestAction(requestId: string, approve: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await respondPortfolioAccessRequest(user, requestId, approve);
    revalidatePath("/app/portfolio");
    return ok(undefined, approve ? "Request approved." : "Request declined.");
  });
}

export async function createRecommendationAction(input: unknown): Promise<ActionResult<Recommendation>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(
      z
        .object({
          projectId: z.string().min(1).nullable().optional(),
          orgId: z.string().min(1).nullable().optional(),
          toUserId: z.string().min(1),
          message: z.string().trim().min(20).max(1000),
          tags: z.array(z.string().trim().max(40)).max(6).default([]),
        })
        .refine((value) => Boolean(value.projectId || value.orgId), "Choose a shared project or organization."),
      input
    );
    const recommendation = await createRecommendation(user, data);
    revalidatePath(`/app/profile/${data.toUserId}`);
    revalidatePath("/app/portfolio");
    return ok(recommendation, "Recommendation posted.");
  });
}

export async function recommendTeamAction(input: unknown): Promise<ActionResult<Recommendation>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parseWithFields(
      z.object({
        projectId: z.string().min(1),
        teamId: z.string().min(1),
        message: z.string().trim().min(20).max(1000),
        tags: z.array(z.string().trim().max(40)).max(6).default([]),
      }),
      input
    );
    const recommendation = await recommendTeam(user, data);
    revalidatePath("/app/portfolio");
    return ok(recommendation, "Team recommendation posted.");
  });
}

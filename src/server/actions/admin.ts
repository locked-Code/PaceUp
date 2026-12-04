"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getStore } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/session";
import { requireAdminPageAction } from "@/server/admin-access";
import { fail, ok, type ActionResult } from "@/lib/errors";
import { logAudit } from "@/server/access";
import { notify } from "@/lib/notify";
import { pricePackage, STORAGE_MARGIN_MAX_PCT, STORAGE_MARGIN_MIN_PCT } from "@/lib/pricing";
import type { AddonDefinition, Plan, PlatformSettings, StoragePackage, User } from "@/lib/types";
import { nowIso } from "@/lib/utils";
import { parse, runAction } from "@/server/action-utils";
import { createTesterInvites, revokeTesterInvite } from "@/server/services/testers";

const reasonSchema = z.string().trim().min(5, "Give a short reason (at least 5 characters).").max(500);

export async function suspendUserAction(input: {
  userId: string;
  reason: string;
}): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const { user: admin } = await requireAdminPageAction("users", "manage");
    if (input.userId === admin.id) return fail("You cannot suspend your own account.");
    const reason = parse(reasonSchema, input.reason);
    const db = getStore();
    const target = await db.collection<User>("users").get(input.userId);
    if (!target || target.status === "deleted") return fail("Member not found.");
    if (target.role === "admin") return fail("Super admin accounts cannot be suspended from here.");
    await db.collection<User>("users").update(target.id, {
      status: "suspended",
      tokenVersion: target.tokenVersion + 1,
      updatedAt: nowIso(),
    });
    await logAudit({
      actor: admin,
      action: "admin.user.suspend",
      targetType: "user",
      targetId: target.id,
      meta: { reason },
    });
    await notify({
      userId: target.id,
      type: "system",
      title: "Your account was suspended",
      body: reason,
    });
    revalidatePath("/app/admin/users");
    return ok(undefined, `${target.name} was suspended and signed out everywhere.`);
  });
}

export async function restoreUserAction(userId: string): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const { user: admin } = await requireAdminPageAction("users", "manage");
    const db = getStore();
    const target = await db.collection<User>("users").get(userId);
    if (!target || target.status !== "suspended") return fail("This member is not suspended.");
    await db.collection<User>("users").update(target.id, { status: "active", updatedAt: nowIso() });
    await logAudit({ actor: admin, action: "admin.user.restore", targetType: "user", targetId: target.id });
    await notify({
      userId: target.id,
      type: "system",
      title: "Your account was restored",
      body: "You can sign in and continue working. Contact support if you have questions.",
    });
    revalidatePath("/app/admin/users");
    return ok(undefined, `${target.name} can sign in again.`);
  });
}

export async function setUserRoleAction(input: {
  userId: string;
  role: "user" | "admin";
}): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const { user: admin } = await requireAdminPageAction("users", "manage");
    if (input.userId === admin.id) return fail("You cannot change your own role.");
    // Assistant admins may not create or demote super admins — that stays with the super admin.
    if (admin.role !== "admin") return fail("Only the super admin can change super admin roles.");
    const role = parse(z.enum(["user", "admin"]), input.role);
    const db = getStore();
    const target = await db.collection<User>("users").get(input.userId);
    if (!target || target.status === "deleted") return fail("Member not found.");
    if (role === "user") {
      const admins = await db.collection<User>("users").find({ where: { role: "admin", status: "active" } });
      if (admins.length <= 1) return fail("At least one active super admin must remain.");
    }
    await db.collection<User>("users").update(target.id, { role, updatedAt: nowIso() });
    await logAudit({
      actor: admin,
      action: "admin.user.role",
      targetType: "user",
      targetId: target.id,
      meta: { from: target.role, to: role },
    });
    revalidatePath("/app/admin/users");
    return ok(undefined, role === "admin" ? `${target.name} is now a super admin.` : `${target.name} is now a member.`);
  });
}

const planUpdateSchema = z.object({
  priceMonthlyCents: z.number().int().min(0).max(10_000_000),
  priceAnnualCents: z.number().int().min(0).max(100_000_000),
  active: z.boolean(),
  limits: z.object({
    projects: z.number().int().min(1).max(10_000),
    membersPerProject: z.number().int().min(1).max(10_000),
    tasksPerProject: z.number().int().min(1).max(1_000_000),
    aiRequestsPerMonth: z.number().int().min(0).max(1_000_000),
    storageMb: z.number().int().min(0).max(10_000_000),
  }),
});

export async function updatePlanAction(planId: string, input: unknown): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const { user: admin } = await requireAdminPageAction("pricing", "manage");
    const data = parse(planUpdateSchema, input);
    const db = getStore();
    const plan = await db.collection<Plan>("plan_definitions").get(planId);
    if (!plan) return fail("Plan not found.");
    await db.collection<Plan>("plan_definitions").update(plan.id, {
      priceMonthlyCents: data.priceMonthlyCents,
      priceAnnualCents: data.priceAnnualCents,
      active: data.active,
      limits: { ...plan.limits, ...data.limits },
      updatedAt: nowIso(),
    });
    await logAudit({
      actor: admin,
      action: "admin.plan.update",
      targetType: "plan",
      targetId: plan.id,
      meta: { monthly: data.priceMonthlyCents, annual: data.priceAnnualCents, active: data.active },
    });
    revalidatePath("/app/admin/pricing");
    return ok(undefined, `${plan.name} plan updated.`);
  });
}

const packageUpdateSchema = z.object({
  monthlyPriceCents: z.number().int().min(0).max(10_000_000),
  annualPriceCents: z.number().int().min(0).max(100_000_000),
  targetMarginPct: z
    .number()
    .min(STORAGE_MARGIN_MIN_PCT, `Storage margin cannot be below ${STORAGE_MARGIN_MIN_PCT}%.`)
    .max(STORAGE_MARGIN_MAX_PCT, `Storage margin cannot exceed ${STORAGE_MARGIN_MAX_PCT}%.`),
  active: z.boolean(),
});

export async function updateStoragePackageAction(packageId: string, input: unknown): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const { user: admin } = await requireAdminPageAction("pricing", "manage");
    const data = parse(packageUpdateSchema, input);
    const db = getStore();
    const pkg = await db.collection<StoragePackage>("storage_packages").get(packageId);
    if (!pkg) return fail("Storage package not found.");
    await db.collection<StoragePackage>("storage_packages").update(pkg.id, {
      monthlyPriceCents: data.monthlyPriceCents,
      annualPriceCents: data.annualPriceCents,
      targetMarginPct: data.targetMarginPct,
      active: data.active,
      updatedAt: nowIso(),
    });
    await logAudit({
      actor: admin,
      action: "admin.storage_package.update",
      targetType: "storage_package",
      targetId: pkg.id,
      meta: { monthly: data.monthlyPriceCents, targetMarginPct: data.targetMarginPct },
    });
    revalidatePath("/app/admin/pricing");
    return ok(undefined, `${pkg.name} updated.`);
  });
}

const addonUpdateSchema = z.object({
  monthlyCents: z.number().int().min(0).max(10_000_000),
  annualCents: z.number().int().min(0).max(100_000_000),
  active: z.boolean(),
});

export async function updateAddonAction(addonId: string, input: unknown): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const { user: admin } = await requireAdminPageAction("pricing", "manage");
    const data = parse(addonUpdateSchema, input);
    const db = getStore();
    const addon = await db.collection<AddonDefinition>("addons").get(addonId);
    if (!addon) return fail("Add-on not found.");
    await db.collection<AddonDefinition>("addons").update(addon.id, {
      monthlyCents: data.monthlyCents,
      annualCents: data.annualCents,
      active: data.active,
      updatedAt: nowIso(),
    });
    await logAudit({
      actor: admin,
      action: "admin.addon.update",
      targetType: "addon",
      targetId: addon.id,
      meta: { monthly: data.monthlyCents, annual: data.annualCents, active: data.active },
    });
    revalidatePath("/app/admin/pricing");
    revalidatePath("/app/billing");
    return ok(undefined, `${addon.name} add-on updated.`);
  });
}

export async function applyRecommendedPackagePriceAction(packageId: string): Promise<ActionResult<{ monthlyPriceCents: number }>> {
  return runAction(async () => {
    const { user: admin } = await requireAdminPageAction("pricing", "manage");
    const db = getStore();
    const [pkg, settings] = await Promise.all([
      db.collection<StoragePackage>("storage_packages").get(packageId),
      db.collection<PlatformSettings>("platform_settings").get("platform"),
    ]);
    if (!pkg) return fail("Storage package not found.");
    if (!settings) return fail("Platform settings are missing.");
    const { annualFromMonthly, clampStorageMargin } = await import("@/lib/pricing");
    const pricing = pricePackage(
      { ...pkg, targetMarginPct: clampStorageMargin(pkg.targetMarginPct) },
      settings.costAssumptions
    );
    if (!Number.isFinite(pricing.recommendedCents) || pricing.recommendedCents <= 0) {
      return fail("Costs and margin do not produce a valid price. Adjust the assumptions first.");
    }
    const annual = annualFromMonthly(pricing.recommendedCents);
    await db.collection<StoragePackage>("storage_packages").update(pkg.id, {
      monthlyPriceCents: pricing.recommendedCents,
      annualPriceCents: annual,
      estimatedCostCents: pricing.costCents,
      updatedAt: nowIso(),
    });
    await logAudit({
      actor: admin,
      action: "admin.storage_package.recommend",
      targetType: "storage_package",
      targetId: pkg.id,
      meta: { monthly: pricing.recommendedCents, costCents: pricing.costCents },
    });
    revalidatePath("/app/admin/pricing");
    return ok({ monthlyPriceCents: pricing.recommendedCents }, "Recommended price applied.");
  });
}

const costAssumptionsSchema = z.object({
  cloudinaryStoragePerGbCents: z.number().min(0).max(1_000_000),
  cloudinaryBandwidthPerGbCents: z.number().min(0).max(1_000_000),
  cloudinaryTransformPer1kCents: z.number().min(0).max(1_000_000),
  cloudinaryVideoPerMinCents: z.number().min(0).max(1_000_000),
  firestoreStoragePerGbCents: z.number().min(0).max(1_000_000),
  firestoreReadPer100kCents: z.number().min(0).max(1_000_000),
  firestoreWritePer100kCents: z.number().min(0).max(1_000_000),
  firestoreIndexPerGbCents: z.number().min(0).max(1_000_000),
  hostingMonthlyCents: z.number().min(0).max(10_000_000),
  backupsMonthlyCents: z.number().min(0).max(10_000_000),
  paymentFeePct: z.number().min(0).max(30),
  fxPct: z.number().min(0).max(30),
  taxPct: z.number().min(0).max(50),
  overheadPct: z.number().min(0).max(200),
  reservePct: z.number().min(0).max(200),
  geminiInputPer1MCents: z.number().min(0).max(10_000_000),
  geminiOutputPer1MCents: z.number().min(0).max(10_000_000),
});

const platformSettingsSchema = z.object({
  supportEmail: z.string().trim().email("Enter a valid support email."),
  targetMarginPct: z.number().min(0).max(90),
  gracePeriodDays: z.number().int().min(0).max(365),
  retentionDays: z.number().int().min(0).max(3650),
  maxFileSizeMb: z.number().int().min(1).max(500),
  maxAssigneesPerTask: z.number().int().min(1).max(100),
  aiEnabled: z.boolean(),
  maintenanceMode: z.boolean(),
  announcement: z.string().trim().max(500).nullable().optional(),
  sponsorEnabled: z.boolean().default(true),
  sponsorLabel: z.string().trim().max(40).default("Sponsored"),
  sponsorTitle: z.string().trim().max(120).default(""),
  sponsorBody: z.string().trim().max(500).default(""),
  sponsorHref: z.string().trim().max(500).default(""),
  sponsorImageUrl: z.string().trim().max(500).nullable().optional(),
  trackingAllowlist: z
    .array(z.string().trim().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i, "Use a bare hostname like analytics.example.com"))
    .max(50)
    .default([]),
  costAssumptions: costAssumptionsSchema,
});

export async function updatePlatformSettingsAction(input: unknown): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const { user: admin } = await requireAdminPageAction("settings", "manage");
    const data = parse(platformSettingsSchema, input);
    const db = getStore();
    await db.collection<PlatformSettings>("platform_settings").update("platform", {
      ...data,
      announcement: data.announcement?.trim() ? data.announcement.trim() : null,
      updatedBy: admin.id,
      updatedAt: nowIso(),
    });
    await logAudit({ actor: admin, action: "admin.platform_settings.update", targetType: "platform_settings", targetId: "platform" });
    revalidatePath("/app", "layout");
    return ok(undefined, "Platform settings saved.");
  });
}

const testerCodeSchema = z.object({
  count: z.number().int().min(1).max(3).default(3),
  emailHint: z.string().trim().max(120).optional().nullable(),
});

export async function generateTesterCodesAction(
  input: unknown
): Promise<ActionResult<{ codes: { id: string; code: string; emailHint: string | null }[] }>> {
  return runAction(async () => {
    const admin = await requireAdmin();
    const data = parse(testerCodeSchema, input);
    const codes = await createTesterInvites(admin, { count: data.count, emailHint: data.emailHint ?? null });
    await logAudit({
      actor: admin,
      action: "admin.tester_codes.create",
      targetType: "tester_invite",
      meta: { count: codes.length },
    });
    revalidatePath("/app/admin/assistants");
    return ok({ codes }, `${codes.length} tester code${codes.length === 1 ? "" : "s"} created. Copy now — codes are shown once.`);
  });
}

export async function revokeTesterCodeAction(inviteId: string): Promise<ActionResult<undefined>> {
  return runAction(async () => {
    const admin = await requireAdmin();
    await revokeTesterInvite(inviteId);
    await logAudit({ actor: admin, action: "admin.tester_codes.revoke", targetType: "tester_invite", targetId: inviteId });
    revalidatePath("/app/admin/assistants");
    return ok(undefined, "Tester code revoked.");
  });
}

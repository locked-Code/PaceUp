import { getStore } from "@/lib/db";
import type { AiUsage, Plan, PlanEntitlements, PlanLimits, Subscription, User } from "@/lib/types";
import { AppError } from "@/lib/errors";

export interface EntitlementContext {
  user: User;
  plan: Plan;
  subscription: Subscription | null;
  premium: boolean;
  aiUsedThisMonth: number;
  storagePackageId: string | null;
}

const FREE_DEFAULT: PlanEntitlements = {
  ai: true,
  gantt: false,
  advancedDependencies: false,
  polls: false,
  advancedAnalytics: false,
  exports: false,
  customBranding: false,
  prioritySupport: false,
  portfolio: true,
};

const FREE_LIMITS: PlanLimits = {
  projects: 25,
  membersPerProject: 25,
  tasksPerProject: 1000,
  aiRequestsPerMonth: 5,
  storageMb: 15,
};

function monthStartIso(): string {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}

export async function getPlanById(planId: string): Promise<Plan | null> {
  return getStore().collection<Plan>("plan_definitions").get(planId);
}

export async function getFreePlan(): Promise<Plan | null> {
  const rows = await getStore()
    .collection<Plan>("plan_definitions")
    .find({ where: { slug: "free" }, limit: 1 });
  return rows[0] ?? null;
}

export async function getActiveSubscription(userId: string): Promise<Subscription | null> {
  const rows = await getStore()
    .collection<Subscription>("subscriptions")
    .find({
      where: { userId, status: { op: "in", value: ["active", "trialing", "past_due"] } },
      orderBy: { field: "createdAt", direction: "desc" },
      limit: 1,
    });
  return rows[0] ?? null;
}

export async function getEntitlements(user: User): Promise<EntitlementContext> {
  const subscription = await getActiveSubscription(user.id);
  let plan = subscription ? await getPlanById(subscription.planId) : null;
  if (!plan) plan = await getFreePlan();

  const aiUsage = await getStore()
    .collection<AiUsage>("ai_usage")
    .find({
      where: {
        userId: user.id,
        ok: true,
        createdAt: { op: ">=", value: monthStartIso() },
      },
    });

  const entitlements = plan?.entitlements ?? FREE_DEFAULT;
  const limits = plan?.limits ?? FREE_LIMITS;
  return {
    user,
    plan:
      plan ??
      ({
        id: "plan_free",
        slug: "free",
        name: "Free",
        description: "",
        priceMonthlyCents: 0,
        priceAnnualCents: 0,
        currency: "USD",
        trialDays: 0,
        entitlements,
        limits,
        features: [],
        active: true,
        order: 1,
        isPremium: false,
        createdAt: "",
        updatedAt: "",
      } as Plan),
    subscription,
    premium: Boolean(plan?.isPremium),
    aiUsedThisMonth: aiUsage.length,
    storagePackageId: user.storagePackageId ?? null,
  };
}

export function requireFeature(ctx: EntitlementContext, feature: keyof PlanEntitlements): void {
  if (!ctx.plan.entitlements[feature]) {
    throw new AppError(
      `“${feature}” is a Premium feature. Upgrade your plan to use it.`,
      { status: 403, code: "premium_required" }
    );
  }
}

export function assertProjectLimit(ctx: EntitlementContext, ownedProjectCount: number): void {
  if (ownedProjectCount >= ctx.plan.limits.projects) {
    throw new AppError(
      `Your plan allows up to ${ctx.plan.limits.projects} projects. Upgrade to create more.`,
      { status: 403, code: "project_limit" }
    );
  }
}

export function assertMemberLimit(ctx: EntitlementContext, memberCount: number): void {
  if (memberCount >= ctx.plan.limits.membersPerProject) {
    throw new AppError(
      `Your plan allows up to ${ctx.plan.limits.membersPerProject} members per project.`,
      { status: 403, code: "member_limit" }
    );
  }
}

export function assertTaskLimit(ctx: EntitlementContext, taskCount: number): void {
  if (taskCount >= ctx.plan.limits.tasksPerProject) {
    throw new AppError(`Your plan allows up to ${ctx.plan.limits.tasksPerProject} tasks per project.`, {
      status: 403,
      code: "task_limit",
    });
  }
}

export function assertAiQuota(ctx: EntitlementContext): void {
  if (!ctx.plan.entitlements.ai) {
    throw new AppError("AI assistance is not included in your plan.", { status: 403, code: "premium_required" });
  }
  if (ctx.aiUsedThisMonth >= ctx.plan.limits.aiRequestsPerMonth) {
    throw new AppError(
      `You have used all ${ctx.plan.limits.aiRequestsPerMonth} AI requests for this month.`,
      { status: 429, code: "ai_quota" }
    );
  }
}

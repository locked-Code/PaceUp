import { getStore } from "@/lib/db";
import type {
  AddonDefinition,
  AddonSubscription,
  AiUsage,
  Organization,
  Plan,
  PlanEntitlements,
  PlanLimits,
  Subscription,
  TrialRecord,
  User,
} from "@/lib/types";
import { AppError } from "@/lib/errors";

export interface EntitlementContext {
  user: User;
  plan: Plan;
  subscription: Subscription | null;
  premium: boolean;
  aiUsedThisMonth: number;
  storagePackageId: string | null;
  trial: TrialRecord | null;
  trialDaysLeft: number;
  org: Organization | null;
  orgPlan: Plan | null;
  activeAddonSlugs: string[];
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
  teamPortfolio: false,
  subteams: false,
  assistants: false,
  orgChart: false,
  canvas: false,
  methodologies: true,
  qrJoin: true,
  adsFree: false,
  messaging: false,
  institution: false,
  supervision: false,
  bulkInvites: false,
  cohorts: false,
  autoGroup: false,
  badgeLocks: false,
  financeDashboard: false,
  notebook: false,
};

const FREE_LIMITS: PlanLimits = {
  projects: 2,
  membersPerProject: 3,
  tasksPerProject: 300,
  aiRequestsPerMonth: 20,
  storageMb: 20,
  teamsPerProject: 0,
  students: 0,
  lecturers: 0,
  supervisees: 0,
};

function monthStartIso(): string {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}

/**
 * Development/testing switch. It NEVER writes a subscription or payment record:
 * billing data stays honest, and turning the flag off restores the real plan.
 * Officially launch with the flag removed.
 */
export function testUnlockAll(): boolean {
  return process.env.TEST_UNLOCK_ALL?.trim().toLowerCase() === "true";
}

let warnedTestUnlock = false;
function warnTestUnlockOnce() {
  if (warnedTestUnlock) return;
  warnedTestUnlock = true;
  console.warn(
    "[paceup] TEST_UNLOCK_ALL is on: every premium feature and limit is unlocked for testing. " +
      "No payment or subscription is created. Unset this flag before launch."
  );
}

const UNLOCKED_ENTITLEMENTS: PlanEntitlements = {
  ai: true,
  gantt: true,
  advancedDependencies: true,
  polls: true,
  advancedAnalytics: true,
  exports: true,
  customBranding: true,
  prioritySupport: true,
  portfolio: true,
  teamPortfolio: true,
  subteams: true,
  assistants: true,
  orgChart: true,
  canvas: true,
  methodologies: true,
  qrJoin: true,
  adsFree: true,
  messaging: true,
  institution: true,
  supervision: true,
  bulkInvites: true,
  cohorts: true,
  autoGroup: true,
  badgeLocks: true,
  financeDashboard: true,
  notebook: true,
};

const UNLOCKED_LIMITS: PlanLimits = {
  projects: 1000,
  membersPerProject: 1000,
  tasksPerProject: 1_000_000,
  aiRequestsPerMonth: 1_000_000,
  storageMb: 102_400,
  teamsPerProject: 1000,
  students: 100_000,
  lecturers: 10_000,
  supervisees: 100_000,
};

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
  const subscription = rows[0] ?? null;
  if (!subscription) return null;
  const now = Date.now();
  if (subscription.status === "trialing" && subscription.trialEndsAt && new Date(subscription.trialEndsAt).getTime() <= now) {
    await getStore().collection<Subscription>("subscriptions").update(subscription.id, {
      status: "expired",
      endedAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    });
    return null;
  }
  if (subscription.status !== "trialing" && new Date(subscription.currentPeriodEnd).getTime() <= now) {
    const graceDays = subscription.status === "past_due" ? 0 : 3;
    if (subscription.status === "active") {
      const graceEndsAt = new Date(new Date(subscription.currentPeriodEnd).getTime() + graceDays * 86_400_000).toISOString();
      await getStore().collection<Subscription>("subscriptions").update(subscription.id, {
        status: "past_due",
        graceEndsAt,
        updatedAt: new Date(now).toISOString(),
      });
      return { ...subscription, status: "past_due", graceEndsAt };
    }
    if (subscription.status === "past_due") {
      const graceEndsAt = subscription.graceEndsAt
        ? new Date(subscription.graceEndsAt).getTime()
        : new Date(subscription.currentPeriodEnd).getTime();
      if (now > graceEndsAt) {
        await getStore().collection<Subscription>("subscriptions").update(subscription.id, {
          status: "expired",
          endedAt: new Date(now).toISOString(),
          updatedAt: new Date(now).toISOString(),
        });
        return null;
      }
    }
  }
  return subscription;
}

async function getTrial(userId: string): Promise<TrialRecord | null> {
  const rows = await getStore()
    .collection<TrialRecord>("trials")
    .find({ where: { userId }, orderBy: { field: "createdAt", direction: "desc" }, limit: 1 });
  return rows[0] ?? null;
}

async function getOrganization(user: User): Promise<Organization | null> {
  if (!user.orgId) return null;
  return getStore().collection<Organization>("organizations").get(user.orgId);
}

export async function getEntitlements(user: User): Promise<EntitlementContext> {
  const subscription = await getActiveSubscription(user.id);
  let plan = subscription ? await getPlanById(subscription.planId) : null;

  const org = await getOrganization(user);
  let orgPlan: Plan | null = null;
  if (org && org.status === "active" && org.subscriptionId) {
    const orgSub = await getStore().collection<Subscription>("subscriptions").get(org.subscriptionId);
    const paid =
      orgSub &&
      ((orgSub.status === "active" && new Date(orgSub.currentPeriodEnd).getTime() > Date.now()) ||
        (orgSub.status === "past_due" &&
          (!orgSub.graceEndsAt || new Date(orgSub.graceEndsAt).getTime() > Date.now())));
    if (paid) {
      orgPlan = orgSub.planId ? await getPlanById(orgSub.planId) : null;
      if (!orgPlan) {
        const rows = await getStore()
          .collection<Plan>("plan_definitions")
          .find({ where: { slug: "crown" }, limit: 1 });
        orgPlan = rows[0] ?? null;
      }
    }
  }

  if (!plan) plan = orgPlan ?? (await getFreePlan());
  else if (orgPlan) plan = orgPlan;

  const trial = await getTrial(user.id);
  const unlocked = testUnlockAll();
  if (unlocked) warnTestUnlockOnce();
  const paidActive = Boolean(
    (subscription && subscription.status !== "trialing" && plan?.isPremium) || orgPlan,
  );
  const trialActive = Boolean(trial && new Date(trial.endsAt).getTime() > Date.now());
  const trialDaysLeft =
    trial && trialActive && !paidActive && !unlocked
      ? Math.max(1, Math.ceil((new Date(trial.endsAt).getTime() - Date.now()) / 86_400_000))
      : 0;

  const basePlan = plan ?? (await getFreePlan());
  const planEntitlements = unlocked
    ? { ...UNLOCKED_ENTITLEMENTS }
    : { ...FREE_DEFAULT, ...(basePlan?.entitlements ?? {}) };
  const planLimits = unlocked ? { ...UNLOCKED_LIMITS } : { ...FREE_LIMITS, ...(basePlan?.limits ?? {}) };

  const entitlements = unlocked
    ? planEntitlements
    : org?.featureOverrides
      ? { ...planEntitlements, ...org.featureOverrides }
      : planEntitlements;

  // Purchased add-ons switch on their entitlement without touching the plan.
  // Organization add-ons cover every member of that tenant.
  const addonRows: AddonSubscription[] = await getStore()
    .collection<AddonSubscription>("addon_subscriptions")
    .find({
      where: {
        ownerType: "user",
        ownerId: user.id,
        status: "active",
      },
    });
  if (org && org.status === "active") {
    addonRows.push(
      ...(await getStore()
        .collection<AddonSubscription>("addon_subscriptions")
        .find({ where: { ownerType: "organization", ownerId: org.id, status: "active" } }))
    );
  }
  const currentTime = Date.now();
  const liveAddonSlugs = Array.from(
    new Set(
      addonRows
        .filter((row) => new Date(row.currentPeriodEnd).getTime() > currentTime)
        .map((row) => row.addonSlug)
    )
  );
  if (liveAddonSlugs.length > 0 && !unlocked) {
    const definitions = await getStore()
      .collection<AddonDefinition>("addons")
      .find({ where: { slug: { op: "in", value: liveAddonSlugs.slice(0, 30) }, active: true } });
    for (const definition of definitions) entitlements[definition.entitlement] = true;
  }

  const aiUsage = await getStore()
    .collection<AiUsage>("ai_usage")
    .find({
      where: {
        userId: user.id,
        ok: true,
        createdAt: { op: ">=", value: monthStartIso() },
      },
    });

  return {
    user,
    plan: basePlan
      ? { ...basePlan, entitlements, limits: planLimits }
      : ({
          id: "plan_free",
          slug: "free",
          name: "Free",
          description: "A permanent free workspace for small teams.",
          priceMonthlyCents: 0,
          priceAnnualCents: 0,
          currency: "USD",
          trialDays: 7,
          entitlements,
          limits: planLimits,
          features: [],
          active: true,
          order: 1,
          isPremium: false,
          createdAt: "",
          updatedAt: "",
        } as Plan),
    subscription,
    premium: Boolean(basePlan?.isPremium || orgPlan || unlocked),
    aiUsedThisMonth: aiUsage.length,
    storagePackageId: user.storagePackageId ?? null,
    trial,
    trialDaysLeft,
    org: org ?? null,
    orgPlan,
    activeAddonSlugs: liveAddonSlugs,
  };
}

export function requireFeature(ctx: EntitlementContext, feature: keyof PlanEntitlements): void {
  if (!ctx.plan.entitlements[feature]) {
    throw new AppError(`“${feature}” is not included in the ${ctx.plan.name} plan. Upgrade to unlock it.`, {
      status: 403,
      code: "premium_required",
    });
  }
}

export function assertProjectLimit(ctx: EntitlementContext, ownedProjectCount: number): void {
  const trialActive = Boolean(ctx.trial && !ctx.premium && new Date(ctx.trial.endsAt).getTime() > Date.now());
  const limit = trialActive ? Math.max(ctx.plan.limits.projects, 3) : ctx.plan.limits.projects;
  if (ownedProjectCount >= limit) {
    throw new AppError(
      trialActive
        ? "The 7-day free trial allows 3 project creations in total. Upgrade to create more."
        : `Your ${ctx.plan.name} plan includes ${limit} project${limit === 1 ? "" : "s"}. Upgrade to create more.`,
      { status: 403, code: "project_limit" }
    );
  }
}

export function assertMemberLimit(ctx: EntitlementContext, memberCount: number): void {
  if (memberCount >= ctx.plan.limits.membersPerProject) {
    throw new AppError(`Your plan allows up to ${ctx.plan.limits.membersPerProject} members per project.`, {
      status: 403,
      code: "member_limit",
    });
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
    throw new AppError("AI assistance is not available on your current plan.", { status: 403, code: "premium_required" });
  }
  if (ctx.aiUsedThisMonth >= ctx.plan.limits.aiRequestsPerMonth) {
    throw new AppError(`You have used all ${ctx.plan.limits.aiRequestsPerMonth} AI requests for this month.`, {
      status: 429,
      code: "ai_quota",
    });
  }
}
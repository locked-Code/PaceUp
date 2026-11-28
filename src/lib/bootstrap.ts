import { getStore } from "@/lib/db";
import type { Plan, PlatformSettings, StoragePackage } from "@/lib/types";
import { DEFAULT_COST_ASSUMPTIONS, DEFAULT_TARGET_MARGIN_PCT, annualFromMonthly, estimatedMonthlyCostCents, recommendedPriceCents } from "@/lib/pricing";
import { nowIso } from "@/lib/utils";

const globalKey = "__paceupBootstrapV1";

interface BootstrapState {
  promise?: Promise<void>;
}

async function insertDefaults(): Promise<void> {
  const db = getStore();
  const settings = db.collection<PlatformSettings>("platform_settings");
  const plans = db.collection<Plan>("plan_definitions");
  const packages = db.collection<StoragePackage>("storage_packages");
  const now = nowIso();

  if (!(await settings.get("platform"))) {
    await settings.insert({
      id: "platform",
      key: "platform",
      supportEmail: "support@paceup.app",
      targetMarginPct: DEFAULT_TARGET_MARGIN_PCT,
      costAssumptions: DEFAULT_COST_ASSUMPTIONS,
      gracePeriodDays: 14,
      retentionDays: 90,
      maxFileSizeMb: 25,
      maxAssigneesPerTask: 20,
      aiEnabled: true,
      maintenanceMode: false,
      announcement: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  if ((await plans.count()) === 0) {
    const free: Plan = {
      id: "plan_free",
      slug: "free",
      name: "Free",
      description: "Everything you need to run your first projects with a small team.",
      priceMonthlyCents: 0,
      priceAnnualCents: 0,
      currency: "USD",
      trialDays: 0,
      entitlements: {
        ai: true,
        gantt: false,
        advancedDependencies: false,
        polls: false,
        advancedAnalytics: false,
        exports: false,
        customBranding: false,
        prioritySupport: false,
        portfolio: true,
      },
      limits: {
        projects: 25,
        membersPerProject: 25,
        tasksPerProject: 1000,
        aiRequestsPerMonth: 5,
        storageMb: 15,
      },
      features: [
        "Up to 25 projects",
        "Phase → batch → task planning",
        "Invitations, assignments and approvals",
        "Month and agenda calendar",
        "Project chat and notifications",
        "15 MB media storage",
        "5 AI assists per month",
      ],
      active: true,
      order: 1,
      isPremium: false,
      createdAt: now,
      updatedAt: now,
    };
    const premiumMonthly = 1900;
    const premium: Plan = {
      id: "plan_premium",
      slug: "premium",
      name: "Premium",
      description: "Advanced planning, AI copilots and reporting for growing teams.",
      priceMonthlyCents: premiumMonthly,
      priceAnnualCents: annualFromMonthly(premiumMonthly, 20),
      currency: "USD",
      trialDays: 14,
      entitlements: {
        ai: true,
        gantt: true,
        advancedDependencies: true,
        polls: true,
        advancedAnalytics: true,
        exports: true,
        customBranding: true,
        prioritySupport: true,
        portfolio: true,
      },
      limits: {
        projects: 5000,
        membersPerProject: 200,
        tasksPerProject: 100_000,
        aiRequestsPerMonth: 2000,
        storageMb: 100,
      },
      features: [
        "Up to 5,000 projects",
        "Gantt and timeline planning",
        "Advanced dependencies and conflict warnings",
        "AI planning, review and risk analysis",
        "Polls, ratings and recognition",
        "Advanced analytics and exports",
        "100 MB included media storage",
        "Priority support",
      ],
      active: true,
      order: 2,
      isPremium: true,
      createdAt: now,
      updatedAt: now,
    };
    await plans.insert(free);
    await plans.insert(premium);
  }

  if ((await packages.count()) === 0) {
    const a = (await settings.get("platform"))!.costAssumptions ?? DEFAULT_COST_ASSUMPTIONS;
    const base = (
      slug: string,
      name: string,
      capacityMb: number,
      description: string,
      extra: Partial<StoragePackage["costs"]>,
      features: string[]
    ): StoragePackage => {
      const costs = {
        deliveryGbPerMonth: Math.ceil(capacityMb / 1024) * 5,
        transformationsPerMonth: 10_000,
        firestoreReadsPerMonth: 250_000,
        firestoreWritesPerMonth: 100_000,
        databaseStorageGb: 0.1,
        maxFileSizeMb: 25,
        videoMinutesPerMonth: 5,
        allocatedPlatformCostCents: 100,
        ...extra,
      };
      const dummyUsage = { ...costs, capacityMb } as any;
      const costCents = estimatedMonthlyCostCents(dummyUsage, a);
      const price = slug === "free" ? 0 : recommendedPriceCents(costCents, DEFAULT_TARGET_MARGIN_PCT, a.paymentFeePct);
      return {
        id: `pkg_${slug}`,
        slug,
        name,
        description,
        capacityMb,
        monthlyPriceCents: price,
        annualPriceCents: price ? annualFromMonthly(price, 20) : 0,
        additionalCapacityMb: Math.max(0, capacityMb),
        additionalPriceCents: price ? Math.round(price * 0.9) : 0,
        targetMarginPct: DEFAULT_TARGET_MARGIN_PCT,
        estimatedCostCents: costCents,
        costs,
        features,
        active: true,
        order: capacityMb,
        createdAt: now,
        updatedAt: now,
      };
    };

    const seeded: StoragePackage[] = [
      base("free", "Free", 15, "Included with every account.", { deliveryGbPerMonth: 0.05, transformationsPerMonth: 0, firestoreReadsPerMonth: 10_000, firestoreWritesPerMonth: 5_000, databaseStorageGb: 0.01, videoMinutesPerMonth: 0, allocatedPlatformCostCents: 0 }, ["15 MB media storage", "Images and documents", "Access control"]),
      base("starter", "Starter", 1024, "For freelancers and small teams.", { deliveryGbPerMonth: 5, transformationsPerMonth: 5_000, allocatedPlatformCostCents: 100 }, ["1 GB media storage", "5 GB monthly delivery", "5,000 transformations", "25 MB max file size"]),
      base("standard", "Standard", 5120, "For working teams with regular delivery.", { deliveryGbPerMonth: 20, transformationsPerMonth: 25_000, firestoreReadsPerMonth: 500_000, firestoreWritesPerMonth: 200_000, databaseStorageGb: 0.25, videoMinutesPerMonth: 30, allocatedPlatformCostCents: 200 }, ["5 GB media storage", "20 GB monthly delivery", "25,000 transformations", "30 video minutes"]),
      base("professional", "Professional", 20_480, "For agencies and established teams.", { deliveryGbPerMonth: 80, transformationsPerMonth: 100_000, firestoreReadsPerMonth: 1_000_000, firestoreWritesPerMonth: 400_000, databaseStorageGb: 0.5, videoMinutesPerMonth: 120, allocatedPlatformCostCents: 400 }, ["20 GB media storage", "80 GB monthly delivery", "100,000 transformations", "120 video minutes"]),
      base("business", "Business", 51_200, "For organizations with heavy media needs.", { deliveryGbPerMonth: 200, transformationsPerMonth: 250_000, firestoreReadsPerMonth: 2_500_000, firestoreWritesPerMonth: 1_000_000, databaseStorageGb: 1, videoMinutesPerMonth: 300, allocatedPlatformCostCents: 700 }, ["50 GB media storage", "200 GB monthly delivery", "250,000 transformations", "300 video minutes", "Priority storage support"]),
    ];
    for (const pkg of seeded) await packages.insert(pkg);
  }
}

export async function ensureDefaults(): Promise<void> {
  const g = globalThis as unknown as Record<string, BootstrapState | undefined>;
  if (!g[globalKey]) g[globalKey] = {};
  if (!g[globalKey]!.promise) {
    g[globalKey]!.promise = insertDefaults().catch((err) => {
      g[globalKey]!.promise = undefined;
      throw err;
    });
  }
  return g[globalKey]!.promise;
}

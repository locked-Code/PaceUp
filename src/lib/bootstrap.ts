import { getStore } from "@/lib/db";
import type { Plan, PlatformSettings, SiteContent, StoragePackage } from "@/lib/types";
import { DEFAULT_COST_ASSUMPTIONS, DEFAULT_TARGET_MARGIN_PCT, annualFromMonthly, estimatedMonthlyCostCents, recommendedPriceCents } from "@/lib/pricing";
import { nowIso } from "@/lib/utils";

const PLAN_SEED_VERSION = 4;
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
      sponsorEnabled: true,
      sponsorLabel: "Sponsored",
      sponsorTitle: "Build faster with PaceUp templates",
      sponsorBody: "Start from a proven project plan. This card is shown in the Free console and on marketing pages only.",
      sponsorHref: "/pricing",
      sponsorImageUrl: null,
      trackingAllowlist: [],
      trialDays: 7,
      trialMaxProjects: 3,
      refundWindowDays: 7,
      revenueReservePct: 1,
      cardFeePct: 6,
      mobileMoneyFeePct: 3,
      fxBufferPct: 2,
      minGrossMarginPct: 40,
      assistantLimit: 2,
      freePlanMessaging: false,
      createdAt: now,
      updatedAt: now,
    });
  } else {
    const existing = (await settings.get("platform"))!;
    const additions = {
      trialDays: existing.trialDays ?? 7,
      trialMaxProjects: existing.trialMaxProjects ?? 3,
      refundWindowDays: existing.refundWindowDays ?? 7,
      revenueReservePct: existing.revenueReservePct ?? 1,
      cardFeePct: existing.cardFeePct ?? 6,
      mobileMoneyFeePct: existing.mobileMoneyFeePct ?? 3,
      fxBufferPct: existing.fxBufferPct ?? 2,
      minGrossMarginPct: existing.minGrossMarginPct ?? 40,
      assistantLimit: existing.assistantLimit ?? 2,
      freePlanMessaging: existing.freePlanMessaging ?? false,
    };
    if (Object.entries(additions).some(([key, value]) => (existing as unknown as Record<string, unknown>)[key] !== value)) {
      await settings.update("platform", { ...additions, updatedAt: now });
    }
  }

  const baseEntitlements = {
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
  };

  const organizationPricing = {
    baseMonthlyCents: 9700,
    includedSeats: 5,
    includedProjects: 500,
    includedStorageMb: 5120,
    includedAi: 500,
    perSeatCents: 1500,
    per500ProjectsCents: 500,
    perGbCents: 40,
    per1000AiCents: 700,
    volumeDiscount10SeatsPct: 10,
    volumeDiscount25SeatsPct: 20,
    minimumGrossMarginPct: 40,
  };

  const planSeeds: Plan[] = [
    {
      id: "plan_free",
      slug: "free",
      name: "Free",
      description: "A permanent free workspace for small teams. No card required.",
      priceMonthlyCents: 0,
      priceAnnualCents: 0,
      currency: "USD",
      trialDays: 7,
      entitlements: { ...baseEntitlements, messaging: false },
      limits: {
        projects: 2,
        membersPerProject: 3,
        tasksPerProject: 300,
        aiRequestsPerMonth: 20,
        storageMb: 20,
        teamsPerProject: 0,
      },
      features: [
        "2 projects with up to 3 members each",
        "20 MB file storage",
        "20 AI assists per month",
        "Phases, batches and task review",
        "No project chat or sub-teams",
        "Paid plans add more projects, storage and chat",
      ],
      active: true,
      order: 1,
      isPremium: false,
      kind: "standard",
      seedVersion: PLAN_SEED_VERSION,
      organizationPricing: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "plan_pro",
      slug: "pro",
      name: "Pro",
      description: "For freelancers and small teams who need delivery structure and files.",
      priceMonthlyCents: 1300,
      priceAnnualCents: annualFromMonthly(1300, 20),
      currency: "USD",
      trialDays: 0,
      entitlements: {
        ...baseEntitlements,
        gantt: true,
        advancedDependencies: true,
        polls: true,
        exports: true,
        customBranding: true,
        teamPortfolio: true,
        subteams: true,
        assistants: true,
        adsFree: true,
        messaging: true,
      },
      limits: {
        projects: 10,
        membersPerProject: 10,
        tasksPerProject: 2_000,
        aiRequestsPerMonth: 300,
        storageMb: 100,
        teamsPerProject: 5,
      },
      features: [
        "10 projects · 10 members each",
        "100 MB media storage",
        "Project chat and image sharing",
        "5 sub-teams per project",
        "Gantt timeline and advanced dependencies",
        "300 AI assists per month",
      ],
      active: true,
      order: 2,
      isPremium: true,
      kind: "standard",
      seedVersion: PLAN_SEED_VERSION,
      organizationPricing: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "plan_premium",
      slug: "premium",
      name: "Premium",
      description: "Advanced analytics, the planning canvas and room for bigger teams.",
      priceMonthlyCents: 2700,
      priceAnnualCents: annualFromMonthly(2700, 20),
      currency: "USD",
      trialDays: 0,
      entitlements: {
        ...baseEntitlements,
        gantt: true,
        advancedDependencies: true,
        polls: true,
        advancedAnalytics: true,
        exports: true,
        customBranding: true,
        prioritySupport: true,
        teamPortfolio: true,
        subteams: true,
        assistants: true,
        orgChart: true,
        canvas: true,
        adsFree: true,
        messaging: true,
      },
      limits: {
        projects: 50,
        membersPerProject: 50,
        tasksPerProject: 10_000,
        aiRequestsPerMonth: 1_500,
        storageMb: 1024,
        teamsPerProject: 10,
      },
      features: [
        "50 projects · 50 members each",
        "1 GB media storage",
        "All standard features: analytics, canvas, org chart",
        "Priority support",
        "1,500 AI assists per month",
      ],
      active: true,
      order: 3,
      isPremium: true,
      kind: "standard",
      seedVersion: PLAN_SEED_VERSION,
      organizationPricing: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "plan_max",
      slug: "max",
      name: "Max",
      description: "Workload insight, nested org chart and priority support for larger teams.",
      priceMonthlyCents: 5800,
      priceAnnualCents: annualFromMonthly(5800, 20),
      currency: "USD",
      trialDays: 0,
      entitlements: {
        ...baseEntitlements,
        gantt: true,
        advancedDependencies: true,
        polls: true,
        advancedAnalytics: true,
        exports: true,
        customBranding: true,
        prioritySupport: true,
        teamPortfolio: true,
        subteams: true,
        assistants: true,
        orgChart: true,
        canvas: true,
        adsFree: true,
        messaging: true,
      },
      limits: {
        projects: 250,
        membersPerProject: 200,
        tasksPerProject: 50_000,
        aiRequestsPerMonth: 5_000,
        storageMb: 10_240,
        teamsPerProject: 25,
      },
      features: [
        "250 projects · 200 members each",
        "10 GB media storage",
        "Org chart and workload insights",
        "5,000 AI assists per month",
        "Priority support",
      ],
      active: true,
      order: 4,
      isPremium: true,
      kind: "standard",
      seedVersion: PLAN_SEED_VERSION,
      organizationPricing: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "plan_crown",
      slug: "crown",
      name: "Organization",
      description: "Per-seat organization workspace with configurable storage, AI and projects.",
      priceMonthlyCents: 9700,
      priceAnnualCents: annualFromMonthly(9700, 20),
      currency: "USD",
      trialDays: 0,
      entitlements: {
        ...baseEntitlements,
        gantt: true,
        advancedDependencies: true,
        polls: true,
        advancedAnalytics: true,
        exports: true,
        customBranding: true,
        prioritySupport: true,
        teamPortfolio: true,
        subteams: true,
        assistants: true,
        orgChart: true,
        canvas: true,
        adsFree: true,
        messaging: true,
      },
      limits: {
        projects: 500,
        membersPerProject: 100,
        tasksPerProject: 100_000,
        aiRequestsPerMonth: 2_000,
        storageMb: 10_240,
        teamsPerProject: 50,
      },
      features: [
        "5 seats · 500 projects included",
        "Configurable storage, AI and seats",
        "Organization console and supervision",
        "QR or code-only membership",
        "10% off at 10 seats · 20% off at 25 seats",
        "Priority support",
      ],
      active: true,
      order: 5,
      isPremium: true,
      kind: "organization",
      seedVersion: PLAN_SEED_VERSION,
      organizationPricing,
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const seed of planSeeds) {
    const existing = (await plans.find({ where: { slug: seed.slug }, limit: 1 }))[0];
    if (!existing) {
      await plans.insert(seed);
      continue;
    }
    if ((existing as Plan).seedVersion !== PLAN_SEED_VERSION) {
      await plans.update(existing.id, {
        name: seed.name,
        description: seed.description,
        priceMonthlyCents: seed.priceMonthlyCents,
        priceAnnualCents: seed.priceAnnualCents,
        trialDays: seed.trialDays,
        entitlements: seed.entitlements,
        limits: seed.limits,
        features: seed.features,
        kind: seed.kind,
        seedVersion: PLAN_SEED_VERSION,
        organizationPricing: seed.organizationPricing,
        updatedAt: now,
      });
      continue;
    }
    const missingEntitlements = Object.fromEntries(
      Object.entries(seed.entitlements).filter(([key]) => !(key in existing.entitlements))
    );
    const missingLimits = Object.fromEntries(
      Object.entries(seed.limits).filter(([key]) => !(key in existing.limits))
    );
    if (Object.keys(missingEntitlements).length || Object.keys(missingLimits).length) {
      await plans.update(existing.id, {
        entitlements: { ...existing.entitlements, ...missingEntitlements },
        limits: { ...existing.limits, ...missingLimits },
        updatedAt: now,
      });
    }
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
      base("starter", "Starter", 1024, "For freelancers and small teams.", { deliveryGbPerMonth: 5, transformationsPerMonth: 5_000, allocatedPlatformCostCents: 100 }, ["1 GB media storage", "5 GB monthly delivery", "5,000 transformations", "25 MB max file size"]),
      base("standard", "Standard", 5120, "For working teams with regular delivery.", { deliveryGbPerMonth: 20, transformationsPerMonth: 25_000, firestoreReadsPerMonth: 500_000, firestoreWritesPerMonth: 200_000, databaseStorageGb: 0.25, videoMinutesPerMonth: 30, allocatedPlatformCostCents: 200 }, ["5 GB media storage", "20 GB monthly delivery", "25,000 transformations", "30 video minutes"]),
      base("professional", "Professional", 20_480, "For agencies and established teams.", { deliveryGbPerMonth: 80, transformationsPerMonth: 100_000, firestoreReadsPerMonth: 1_000_000, firestoreWritesPerMonth: 400_000, databaseStorageGb: 0.5, videoMinutesPerMonth: 120, allocatedPlatformCostCents: 400 }, ["20 GB media storage", "80 GB monthly delivery", "100,000 transformations", "120 video minutes"]),
      base("business", "Business", 51_200, "For organizations with heavy media needs.", { deliveryGbPerMonth: 200, transformationsPerMonth: 250_000, firestoreReadsPerMonth: 2_500_000, firestoreWritesPerMonth: 1_000_000, databaseStorageGb: 1, videoMinutesPerMonth: 300, allocatedPlatformCostCents: 700 }, ["50 GB media storage", "200 GB monthly delivery", "250,000 transformations", "300 video minutes", "Priority storage support"]),
    ];
    for (const pkg of seeded) await packages.insert(pkg);
  }
  const staleFree = await packages.find({ where: { slug: "free" }, limit: 1 });
  if (staleFree[0] && staleFree[0].active) {
    await packages.update(staleFree[0].id, { active: false, capacityMb: 0, updatedAt: nowIso() });
  }

  const content = db.collection<SiteContent>("site_content");
  if ((await content.count()) === 0) {
    const seeds: Array<Pick<SiteContent, "page" | "section" | "label" | "value" | "valueType" | "zone">> = [
      { page: "landing", section: "hero", label: "Headline", value: "Plan smart.\nMove forward.", valueType: "text", zone: "content" },
      {
        page: "landing",
        section: "hero",
        label: "Subheadline",
        value:
          "PaceUp turns scattered projects into a clear phase → batch → task plan, with reviews, teams and real delivery insight.",
        valueType: "text",
        zone: "content",
      },
      { page: "landing", section: "hero", label: "Primary call to action", value: "Start your 7-day trial", valueType: "text", zone: "content" },
      {
        page: "about",
        section: "intro",
        label: "About PaceUp",
        value:
          "PaceUp is a project management workspace built for teams that need structure without bureaucracy. Plan in phases and batches, assign clear ownership, review work properly and see what is actually moving.",
        valueType: "text",
        zone: "content",
      },
      {
        page: "faq",
        section: "trial",
        label: "How does the free trial work?",
        value:
          "The Free plan is permanent: 2 projects, 20 MB of file storage and 20 AI assists each month, no card required. A new device also gets a 7-day trial that allows a 3rd project creation. Paid plans add more projects, storage, chat and advanced planning.",
        valueType: "text",
        zone: "content",
      },
      { page: "pricing", section: "intro", label: "Pricing intro", value: "Simple plans. Clear limits. No hidden overages.", valueType: "text", zone: "content" },
      { page: "footer", section: "contact", label: "Support email", value: "support@paceup.app", valueType: "text", zone: "content" },
    ];
    for (const [index, seed] of seeds.entries()) {
      await content.insert({
        id: `site_${index + 1}`,
        ...seed,
        status: "published",
        draftValue: null,
        updatedBy: null,
        publishedAt: now,
        createdAt: now,
        updatedAt: now,
      });
    }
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

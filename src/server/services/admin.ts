import { getStore } from "@/lib/db";
import type {
  AddonDefinition,
  AiUsage,
  AuditLog,
  CostLedgerEntry,
  Invoice,
  Organization,
  Payment,
  Plan,
  PlatformSettings,
  Project,
  ProjectMember,
  Refund,
  Resource,
  StoragePackage,
  Subscription,
  Task,
  User,
} from "@/lib/types";
import { pricePackage, type PackagePricing } from "@/lib/pricing";
import { storageCategory } from "@/server/services/storage";
import { isTestAccount } from "@/lib/analytics-scope";
import { continentFor, type Continent } from "@/lib/geo";

export interface AdminOverview {
  counts: {
    users: number;
    activeUsers: number;
    suspendedUsers: number;
    projects: number;
    activeProjects: number;
    tasks: number;
    memberships: number;
    activeSubscriptions: number;
  };
  revenue: {
    paidInvoicesCents: number;
    mrrCents: number;
    currency: string;
  };
  storage: {
    totalBytes: number;
    byProvider: { provider: string; bytes: number; files: number }[];
    byCategory: { category: string; bytes: number }[];
    topOwners: { userId: string; name: string; bytes: number; files: number }[];
  };
  ai: { requestsThisMonth: number; costCentsThisMonth: number };
  countries: { country: string; continent: Continent; users: number; projects: number }[];
  continents: { continent: Continent; users: number; projects: number; organizations: number }[];
  excludedTestAccounts: number;
  recentUsers: Pick<User, "id" | "name" | "email" | "createdAt" | "status">[];
  recentAudit: AuditLog[];
}

const MONTH_MS = 31 * 24 * 60 * 60 * 1000;

export async function getAdminOverview(): Promise<AdminOverview> {
  const db = getStore();
  const [users, projects, memberships, tasks, resources, subscriptions, invoices, plans, aiUsage, audit, organizations] =
    await Promise.all([
      db.collection<User>("users").find({ orderBy: { field: "createdAt", direction: "desc" } }),
      db.collection<Project>("projects").find(),
      db.collection<ProjectMember>("project_members").find({ where: { status: "active" } }),
      db.collection<Task>("tasks").count(),
      db.collection<Resource>("resources").find(),
      db.collection<Subscription>("subscriptions").find({ where: { status: "active" } }),
      db.collection<Invoice>("invoices").find({ where: { status: "paid" } }),
      db.collection<Plan>("plan_definitions").find(),
      db.collection<AiUsage>("ai_usage").find({
        where: { ok: true, createdAt: { op: ">=", value: new Date(Date.now() - MONTH_MS).toISOString() } },
      }),
      db.collection<AuditLog>("audit_logs").find({ orderBy: { field: "createdAt", direction: "desc" }, limit: 60 }),
      db.collection<Organization>("organizations").find(),
    ]);

  // QA, E2E and presence-probe accounts are excluded from every platform metric
  // so the dashboard only reflects real usage and real money.
  const excludedTestAccounts = users.filter(isTestAccount).length;
  const realUsers = users.filter((u) => !isTestAccount(u));
  const realUserIds = new Set(realUsers.map((u) => u.id));
  const realProjects = projects.filter((p) => realUserIds.has(p.ownerId));
  const realProjectIds = new Set(realProjects.map((p) => p.id));
  const realMemberships = memberships.filter((m) => realUserIds.has(m.userId) && realProjectIds.has(m.projectId));
  const realSubscriptions = subscriptions.filter((s) => realUserIds.has(s.userId));
  const realInvoices = invoices.filter((i) => realUserIds.has(i.userId));
  const realResources = resources.filter((r) => realUserIds.has(r.ownerId));
  const realOrganizations = organizations.filter((o) => realUserIds.has(o.ownerId));

  const planById = new Map(plans.map((p) => [p.id, p]));
  let mrrCents = 0;
  for (const sub of realSubscriptions) {
    const plan = planById.get(sub.planId);
    if (!plan) continue;
    mrrCents += sub.interval === "annual" ? Math.round(plan.priceAnnualCents / 12) : plan.priceMonthlyCents;
  }

  const providerTotals = new Map<string, { bytes: number; files: number }>();
  const categoryTotals = new Map<string, number>();
  const ownerTotals = new Map<string, { bytes: number; files: number }>();
  let totalBytes = 0;
  for (const resource of realResources) {
    const bytes = resource.sizeBytes || 0;
    totalBytes += bytes;
    const provider = providerTotals.get(resource.provider) ?? { bytes: 0, files: 0 };
    providerTotals.set(resource.provider, { bytes: provider.bytes + bytes, files: provider.files + 1 });
    const category = storageCategory(resource.mimeType, resource.fileName);
    categoryTotals.set(category, (categoryTotals.get(category) ?? 0) + bytes);
    const owner = ownerTotals.get(resource.ownerId) ?? { bytes: 0, files: 0 };
    ownerTotals.set(resource.ownerId, { bytes: owner.bytes + bytes, files: owner.files + 1 });
  }
  const userById = new Map(realUsers.map((u) => [u.id, u]));

  const countries = new Map<string, { continent: Continent; users: number; projects: number }>();
  for (const user of realUsers) {
    if (!user.country || user.status === "deleted") continue;
    const row = countries.get(user.country) ?? { continent: continentFor(user.country), users: 0, projects: 0 };
    row.users += 1;
    countries.set(user.country, row);
  }
  for (const project of realProjects) {
    const ownerMembership = realMemberships.find((m) => m.projectId === project.id && m.role === "owner");
    const owner = ownerMembership ? userById.get(ownerMembership.userId) : null;
    if (!owner?.country) continue;
    const row = countries.get(owner.country) ?? { continent: continentFor(owner.country), users: 0, projects: 0 };
    row.projects += 1;
    countries.set(owner.country, row);
  }
  const countriesList = Array.from(countries, ([country, v]) => ({ country, ...v })).sort((a, b) => b.users - a.users);

  const continents = new Map<Continent, { users: number; projects: number; organizations: number }>();
  for (const row of countriesList) {
    const bucket = continents.get(row.continent) ?? { users: 0, projects: 0, organizations: 0 };
    bucket.users += row.users;
    bucket.projects += row.projects;
    continents.set(row.continent, bucket);
  }
  for (const org of realOrganizations) {
    const owner = userById.get(org.ownerId);
    const continent = continentFor(owner?.country);
    const bucket = continents.get(continent) ?? { users: 0, projects: 0, organizations: 0 };
    bucket.organizations += 1;
    continents.set(continent, bucket);
  }

  return {
    counts: {
      users: realUsers.length,
      activeUsers: realUsers.filter((u) => u.status === "active").length,
      suspendedUsers: realUsers.filter((u) => u.status === "suspended").length,
      projects: realProjects.length,
      activeProjects: realProjects.filter((p) => p.status === "active").length,
      tasks,
      memberships: realMemberships.length,
      activeSubscriptions: realSubscriptions.length,
    },
    revenue: {
      paidInvoicesCents: realInvoices.reduce((sum, invoice) => sum + invoice.totalCents, 0),
      mrrCents,
      currency: realInvoices[0]?.currency ?? "USD",
    },
    storage: {
      totalBytes,
      byProvider: Array.from(providerTotals, ([provider, v]) => ({ provider, ...v })).sort((a, b) => b.bytes - a.bytes),
      byCategory: Array.from(categoryTotals, ([category, bytes]) => ({ category, bytes })).sort((a, b) => b.bytes - a.bytes),
      topOwners: Array.from(ownerTotals, ([userId, v]) => ({
        userId,
        name: userById.get(userId)?.name ?? "Deleted member",
        ...v,
      }))
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 5),
    },
    ai: {
      requestsThisMonth: aiUsage.length,
      costCentsThisMonth: aiUsage.reduce((sum, row) => sum + row.costCents, 0),
    },
    countries: countriesList,
    continents: Array.from(continents, ([continent, v]) => ({ continent, ...v })).sort((a, b) => b.users - a.users),
    excludedTestAccounts,
    recentUsers: realUsers.slice(0, 8).map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      createdAt: u.createdAt,
      status: u.status,
    })),
    recentAudit: audit.filter((log) => !log.actorId || realUserIds.has(log.actorId)).slice(0, 15),
  };
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: User["role"];
  status: User["status"];
  country: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  emailVerified: boolean;
  projectCount: number;
}

export async function listAdminUsers(filter: { q?: string; status?: string; role?: string }): Promise<AdminUserRow[]> {
  const db = getStore();
  const [users, memberships] = await Promise.all([
    db.collection<User>("users").find({ orderBy: { field: "createdAt", direction: "desc" } }),
    db.collection<ProjectMember>("project_members").find({ where: { status: "active" } }),
  ]);
  const counts = new Map<string, number>();
  for (const member of memberships) counts.set(member.userId, (counts.get(member.userId) ?? 0) + 1);
  const q = filter.q?.trim().toLowerCase();

  return users
    .filter((u) => {
      if (filter.status && filter.status !== "all" && u.status !== filter.status) return false;
      if (filter.role && filter.role !== "all" && u.role !== filter.role) return false;
      if (q && !u.name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) return false;
      return true;
    })
    .slice(0, 200)
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      status: u.status,
      country: u.country ?? null,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt ?? null,
      emailVerified: u.emailVerified,
      projectCount: counts.get(u.id) ?? 0,
    }));
}

export async function listAuditLogs(filter: { q?: string; limit?: number }): Promise<AuditLog[]> {
  const rows = await getStore()
    .collection<AuditLog>("audit_logs")
    .find({ orderBy: { field: "createdAt", direction: "desc" }, limit: filter.limit ?? 120 });
  const q = filter.q?.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter(
    (row) =>
      row.action.toLowerCase().includes(q) ||
      row.actorEmail?.toLowerCase().includes(q) ||
      row.targetId?.toLowerCase().includes(q)
  );
}

export interface PackagePricingRow extends PackagePricing {
  package: StoragePackage;
}

export interface PricingAdminData {
  settings: PlatformSettings;
  plans: Plan[];
  packages: PackagePricingRow[];
  addons: AddonDefinition[];
}

export async function getPricingAdminData(): Promise<PricingAdminData> {
  const db = getStore();
  const [settings, plans, packages, addons] = await Promise.all([
    db.collection<PlatformSettings>("platform_settings").get("platform"),
    db.collection<Plan>("plan_definitions").find({ orderBy: { field: "order", direction: "asc" } }),
    db.collection<StoragePackage>("storage_packages").find({ orderBy: { field: "order", direction: "asc" } }),
    db.collection<AddonDefinition>("addons").find({ orderBy: { field: "order", direction: "asc" } }),
  ]);
  if (!settings) throw new Error("Platform settings are missing. Re-run the bootstrap seed.");
  const priced = packages.map((pkg) => ({ ...pricePackage(pkg, settings.costAssumptions), package: pkg }));
  return {
    settings,
    plans,
    packages: priced,
    addons,
  };
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const settings = await getStore().collection<PlatformSettings>("platform_settings").get("platform");
  if (!settings) throw new Error("Platform settings are missing. Re-run the bootstrap seed.");
  return settings;
}

/* --------------------------- Money dashboard ---------------------------- */

export interface MoneyMonthPoint {
  month: string;
  grossCents: number;
  feesCents: number;
  refundsCents: number;
  netCents: number;
  costsCents: number;
  profitCents: number;
}

export interface MoneyAdvisory {
  title: string;
  detail: string;
  tone: "info" | "warning" | "danger";
}

export interface MoneyForecastPoint {
  month: string;
  projectedNetCents: number;
  projectedCostsCents: number;
  projectedProfitCents: number;
}

export interface MoneyDashboard {
  currency: string;
  grossCents: number;
  feesCents: number;
  refundedCents: number;
  netRevenueCents: number;
  costsCents: number;
  profitCents: number;
  reserveCents: number;
  mrrCents: number;
  arrCents: number;
  grossMarginPct: number | null;
  feeSharePct: number | null;
  activeSubscribers: number;
  churnRatePct: number | null;
  churnedLast30d: number;
  avgMonthlyNetCents: number;
  avgMonthlyCostsCents: number;
  monthlyBurnCents: number;
  runwayMonths: number | null;
  costMix: { category: string; amountCents: number; sharePct: number }[];
  forecast: MoneyForecastPoint[];
  advisories: MoneyAdvisory[];
  byMethod: { method: string; payments: number; grossCents: number; feeCents: number; netCents: number }[];
  planMix: { planId: string; name: string; subscribers: number; mrrCents: number }[];
  months: MoneyMonthPoint[];
  recentRefunds: (Refund & { userEmail: string | null })[];
  recentPayments: Pick<Payment, "id" | "userId" | "amountCents" | "feeCents" | "netCents" | "method" | "status" | "createdAt" | "kind">[];
}

const COST_CATEGORIES = new Set(["ai", "storage", "infrastructure", "support"]);

export async function getMoneyDashboard(): Promise<MoneyDashboard> {
  const db = getStore();
  const [payments, refunds, ledger, subscriptions, plans, users] = await Promise.all([
    db.collection<Payment>("payments").find({ orderBy: { field: "createdAt", direction: "desc" } }),
    db.collection<Refund>("refunds").find({ orderBy: { field: "createdAt", direction: "desc" } }),
    db.collection<CostLedgerEntry>("cost_ledger").find(),
    db.collection<Subscription>("subscriptions").find(),
    db.collection<Plan>("plan_definitions").find(),
    db.collection<User>("users").find(),
  ]);

  const userById = new Map(users.map((u) => [u.id, u]));
  const planById = new Map(plans.map((p) => [p.id, p]));
  const earned = payments.filter((p) => p.status === "succeeded" || p.status === "refunded");

  const grossCents = earned.reduce((sum, p) => sum + p.amountCents, 0);
  const feesCents = earned.reduce((sum, p) => sum + (p.feeCents ?? 0), 0);
  const completedRefunds = refunds.filter((r) => r.status === "completed");
  const refundedCents = completedRefunds.reduce((sum, r) => sum + r.amountCents, 0);
  const costsCents = ledger
    .filter((row) => COST_CATEGORIES.has(row.category))
    .reduce((sum, row) => sum + row.amountCents, 0);
  const reserveCents = ledger.filter((row) => row.category === "reserve").reduce((sum, row) => sum + row.amountCents, 0);
  const netRevenueCents = grossCents - refundedCents;

  const methodTotals = new Map<string, { payments: number; grossCents: number; feeCents: number; netCents: number }>();
  for (const payment of earned) {
    const key = payment.method ?? "unknown";
    const row = methodTotals.get(key) ?? { payments: 0, grossCents: 0, feeCents: 0, netCents: 0 };
    row.payments += 1;
    row.grossCents += payment.amountCents;
    row.feeCents += payment.feeCents ?? 0;
    row.netCents += payment.netCents ?? payment.amountCents;
    methodTotals.set(key, row);
  }

  const activeSubs = subscriptions.filter((sub) => sub.status === "active" || sub.status === "trialing");
  const planTotals = new Map<string, { subscribers: number; mrrCents: number }>();
  for (const sub of activeSubs) {
    const plan = planById.get(sub.planId);
    if (!plan) continue;
    const row = planTotals.get(plan.id) ?? { subscribers: 0, mrrCents: 0 };
    row.subscribers += 1;
    row.mrrCents += sub.interval === "annual" ? Math.round(plan.priceAnnualCents / 12) : plan.priceMonthlyCents;
    planTotals.set(plan.id, row);
  }
  const mrrCents = Array.from(planTotals.values()).reduce((sum, row) => sum + row.mrrCents, 0);

  const months: MoneyMonthPoint[] = [];
  const now = new Date();
  for (let offset = 5; offset >= 0; offset -= 1) {
    const cursor = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;
    const label = cursor.toLocaleString("en", { month: "short" });
    const monthPayments = earned.filter((p) => p.createdAt.slice(0, 7) === key);
    const monthRefunds = completedRefunds.filter((r) => (r.completedAt ?? r.createdAt).slice(0, 7) === key);
    const monthCosts = ledger.filter((row) => COST_CATEGORIES.has(row.category) && row.occurredAt.slice(0, 7) === key);
    const gross = monthPayments.reduce((sum, p) => sum + p.amountCents, 0);
    const fees = monthPayments.reduce((sum, p) => sum + (p.feeCents ?? 0), 0);
    const refunded = monthRefunds.reduce((sum, r) => sum + r.amountCents, 0);
    const costs = monthCosts.reduce((sum, row) => sum + row.amountCents, 0);
    months.push({
      month: label,
      grossCents: gross,
      feesCents: fees,
      refundsCents: refunded,
      netCents: gross - refunded,
      costsCents: costs,
      profitCents: gross - refunded - fees - costs,
    });
  }

  const totalProfitCents = netRevenueCents - feesCents - costsCents;
  const grossMarginPct = netRevenueCents > 0 ? Math.round((totalProfitCents / netRevenueCents) * 1000) / 10 : null;
  const feeSharePct = grossCents > 0 ? Math.round((feesCents / grossCents) * 1000) / 10 : null;

  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const churnedLast30d = subscriptions.filter(
    (sub) => sub.status === "canceled" && (sub.canceledAt ?? sub.endedAt ?? sub.updatedAt) >= thirtyDaysAgo
  ).length;
  const churnBase = activeSubs.length + churnedLast30d;
  const churnRatePct = churnBase > 0 ? Math.round((churnedLast30d / churnBase) * 1000) / 10 : null;

  const costMixTotals = new Map<string, number>();
  for (const row of ledger) {
    if (!COST_CATEGORIES.has(row.category)) continue;
    costMixTotals.set(row.category, (costMixTotals.get(row.category) ?? 0) + row.amountCents);
  }
  const costMix = Array.from(costMixTotals, ([category, amountCents]) => ({
    category,
    amountCents,
    sharePct: costsCents > 0 ? Math.round((amountCents / costsCents) * 1000) / 10 : 0,
  })).sort((a, b) => b.amountCents - a.amountCents);

  const trailing = months.slice(-3);
  const avgMonthlyNetCents = Math.round(trailing.reduce((sum, m) => sum + m.netCents, 0) / Math.max(trailing.length, 1));
  const avgMonthlyCostsCents = Math.round(trailing.reduce((sum, m) => sum + m.costsCents, 0) / Math.max(trailing.length, 1));
  const monthlyBurnCents = Math.max(0, avgMonthlyCostsCents - avgMonthlyNetCents);
  const runwayMonths = monthlyBurnCents > 0 ? Math.round((reserveCents / monthlyBurnCents) * 10) / 10 : null;

  const forecast: MoneyForecastPoint[] = [];
  for (let offset = 1; offset <= 3; offset += 1) {
    const cursor = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const projectedNetCents = Math.max(0, avgMonthlyNetCents);
    forecast.push({
      month: cursor.toLocaleString("en", { month: "short", year: "numeric" }),
      projectedNetCents,
      projectedCostsCents: avgMonthlyCostsCents,
      projectedProfitCents: projectedNetCents - avgMonthlyCostsCents,
    });
  }

  const advisories: MoneyAdvisory[] = [];
  if (totalProfitCents < 0) {
    advisories.push({
      title: "Spending exceeds revenue",
      detail: `All-time profit is negative by ${Math.abs(netRevenueCents - feesCents - costsCents) / 100} ${earned[0]?.currency ?? "USD"}. Review the cost mix below and prioritise the largest line before adding new paid dependencies.`,
      tone: "danger",
    });
  }
  if (mrrCents === 0 && grossCents > 0) {
    advisories.push({
      title: "No recurring revenue yet",
      detail: "Every collected payment so far is one-off. Converting a few active free or trialing accounts to monthly plans would create predictable MRR and make forecasting meaningful.",
      tone: "warning",
    });
  }
  if (feeSharePct != null && feeSharePct >= 5) {
    advisories.push({
      title: `Provider fees take ${feeSharePct}% of gross`,
      detail: "Card payments carry a 6% fee versus 3% for mobile money. Prompting for mobile money where it is common can raise the amount that stays with PaceUp.",
      tone: "warning",
    });
  }
  if (churnRatePct != null && churnRatePct >= 5) {
    advisories.push({
      title: `Churn is ${churnRatePct}% over 30 days`,
      detail: `${churnedLast30d} subscription(s) canceled recently. Check support threads and failed payments for the cause before discounting.`,
      tone: "warning",
    });
  }
  if (runwayMonths != null && runwayMonths < 3) {
    advisories.push({
      title: `Reserve covers ${runwayMonths} month(s) of burn`,
      detail: "At the trailing three-month burn rate the reserve would be exhausted quickly. Treat this as a planning signal only; keep the reserve untouched and delay non-essential upgrades.",
      tone: "danger",
    });
  }
  if (advisories.length === 0) {
    advisories.push({
      title: "No pressure signals detected",
      detail: "Revenue covers costs and no churn or fee anomalies are visible in the recorded data. Keep recording every cost in the ledger so this view stays accurate.",
      tone: "info",
    });
  }

  return {
    currency: earned[0]?.currency ?? "USD",
    grossCents,
    feesCents,
    refundedCents,
    netRevenueCents,
    costsCents,
    profitCents: netRevenueCents - feesCents - costsCents,
    reserveCents,
    mrrCents,
    arrCents: mrrCents * 12,
    grossMarginPct,
    feeSharePct,
    activeSubscribers: activeSubs.length,
    churnRatePct,
    churnedLast30d,
    avgMonthlyNetCents,
    avgMonthlyCostsCents,
    monthlyBurnCents,
    runwayMonths,
    costMix,
    forecast,
    advisories,
    byMethod: Array.from(methodTotals, ([method, row]) => ({ method, ...row })).sort((a, b) => b.grossCents - a.grossCents),
    planMix: Array.from(planTotals, ([planId, row]) => ({ planId, name: planById.get(planId)?.name ?? planId, ...row })).sort(
      (a, b) => b.mrrCents - a.mrrCents
    ),
    months,
    recentRefunds: refunds.slice(0, 8).map((refund) => ({
      ...refund,
      userEmail: userById.get(refund.userId)?.email ?? null,
    })),
    recentPayments: payments.slice(0, 10).map((p) => ({
      id: p.id,
      userId: p.userId,
      amountCents: p.amountCents,
      feeCents: p.feeCents,
      netCents: p.netCents,
      method: p.method,
      status: p.status,
      createdAt: p.createdAt,
      kind: p.kind,
    })),
  };
}

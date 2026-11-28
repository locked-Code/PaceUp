import { getStore } from "@/lib/db";
import type {
  AiUsage,
  AuditLog,
  Invoice,
  Plan,
  PlatformSettings,
  Project,
  ProjectMember,
  Resource,
  StoragePackage,
  Subscription,
  Task,
  User,
} from "@/lib/types";
import { pricePackage, type PackagePricing } from "@/lib/pricing";
import { storageCategory } from "@/server/services/storage";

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
  countries: { country: string; users: number; projects: number }[];
  recentUsers: Pick<User, "id" | "name" | "email" | "createdAt" | "status">[];
  recentAudit: AuditLog[];
}

const MONTH_MS = 31 * 24 * 60 * 60 * 1000;

export async function getAdminOverview(): Promise<AdminOverview> {
  const db = getStore();
  const [users, projects, memberships, tasks, resources, subscriptions, invoices, plans, aiUsage, audit] =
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
      db.collection<AuditLog>("audit_logs").find({ orderBy: { field: "createdAt", direction: "desc" }, limit: 15 }),
    ]);

  const planById = new Map(plans.map((p) => [p.id, p]));
  let mrrCents = 0;
  for (const sub of subscriptions) {
    const plan = planById.get(sub.planId);
    if (!plan) continue;
    mrrCents += sub.interval === "annual" ? Math.round(plan.priceAnnualCents / 12) : plan.priceMonthlyCents;
  }

  const providerTotals = new Map<string, { bytes: number; files: number }>();
  const categoryTotals = new Map<string, number>();
  const ownerTotals = new Map<string, { bytes: number; files: number }>();
  let totalBytes = 0;
  for (const resource of resources) {
    const bytes = resource.sizeBytes || 0;
    totalBytes += bytes;
    const provider = providerTotals.get(resource.provider) ?? { bytes: 0, files: 0 };
    providerTotals.set(resource.provider, { bytes: provider.bytes + bytes, files: provider.files + 1 });
    const category = storageCategory(resource.mimeType, resource.fileName);
    categoryTotals.set(category, (categoryTotals.get(category) ?? 0) + bytes);
    const owner = ownerTotals.get(resource.ownerId) ?? { bytes: 0, files: 0 };
    ownerTotals.set(resource.ownerId, { bytes: owner.bytes + bytes, files: owner.files + 1 });
  }
  const userById = new Map(users.map((u) => [u.id, u]));

  const countries = new Map<string, { users: number; projects: number }>();
  for (const user of users) {
    if (!user.country || user.status === "deleted") continue;
    const row = countries.get(user.country) ?? { users: 0, projects: 0 };
    row.users += 1;
    countries.set(user.country, row);
  }
  for (const project of projects) {
    const ownerMembership = memberships.find((m) => m.projectId === project.id && m.role === "owner");
    const owner = ownerMembership ? userById.get(ownerMembership.userId) : null;
    if (!owner?.country) continue;
    const row = countries.get(owner.country) ?? { users: 0, projects: 0 };
    row.projects += 1;
    countries.set(owner.country, row);
  }

  return {
    counts: {
      users: users.length,
      activeUsers: users.filter((u) => u.status === "active").length,
      suspendedUsers: users.filter((u) => u.status === "suspended").length,
      projects: projects.length,
      activeProjects: projects.filter((p) => p.status === "active").length,
      tasks,
      memberships: memberships.length,
      activeSubscriptions: subscriptions.length,
    },
    revenue: {
      paidInvoicesCents: invoices.reduce((sum, invoice) => sum + invoice.totalCents, 0),
      mrrCents,
      currency: invoices[0]?.currency ?? "USD",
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
    countries: Array.from(countries, ([country, v]) => ({ country, ...v })).sort((a, b) => b.users - a.users),
    recentUsers: users.slice(0, 8).map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      createdAt: u.createdAt,
      status: u.status,
    })),
    recentAudit: audit,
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
}

export async function getPricingAdminData(): Promise<PricingAdminData> {
  const db = getStore();
  const [settings, plans, packages] = await Promise.all([
    db.collection<PlatformSettings>("platform_settings").get("platform"),
    db.collection<Plan>("plan_definitions").find({ orderBy: { field: "order", direction: "asc" } }),
    db.collection<StoragePackage>("storage_packages").find({ orderBy: { field: "order", direction: "asc" } }),
  ]);
  if (!settings) throw new Error("Platform settings are missing. Re-run the bootstrap seed.");
  const priced = packages.map((pkg) => ({ ...pricePackage(pkg, settings.costAssumptions), package: pkg }));
  return {
    settings,
    plans,
    packages: priced,
  };
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const settings = await getStore().collection<PlatformSettings>("platform_settings").get("platform");
  if (!settings) throw new Error("Platform settings are missing. Re-run the bootstrap seed.");
  return settings;
}

import { createHash } from "node:crypto";
import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso } from "@/lib/utils";
import type {
  AiUsage,
  AuditLog,
  JoinCode,
  Organization,
  OrganizationMember,
  Plan,
  Subscription,
  User,
} from "@/lib/types";
import { logAudit } from "@/server/access";
import { notify } from "@/lib/notify";
import { removalReasonLabels } from "@/lib/removal";
import { recordMembershipEvent } from "./membership-events";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomCode(length = 8): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

function hashCode(code: string): string {
  return createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
}

export interface OrgConfig {
  seats: number;
  projects: number;
  storageGb: number;
  aiPerMonth: number;
}

export interface OrgQuote {
  baseCents: number;
  monthlyCents: number;
  discountPct: number;
  floorCents: number;
  belowFloor: boolean;
  breakdown: { label: string; cents: number }[];
}

export async function orgPricing(): Promise<Plan["organizationPricing"]> {
  const rows = await getStore().collection<Plan>("plan_definitions").find({ where: { slug: "crown" }, limit: 1 });
  return rows[0]?.organizationPricing ?? null;
}

/**
 * Pay-as-you-go organization pricing. Extras are added to the base, volume
 * discounts apply to the whole subtotal, and a floor protects the agreed 40%
 * gross margin after payment fees.
 */
export function quoteOrganization(config: OrgConfig, pricing: NonNullable<Plan["organizationPricing"]>): OrgQuote {
  const seats = Math.max(1, Math.round(config.seats));
  const projects = Math.max(1, Math.round(config.projects));
  const storageGb = Math.max(0, config.storageGb);
  const ai = Math.max(0, Math.round(config.aiPerMonth));

  const extraSeats = Math.max(0, seats - pricing.includedSeats);
  const projectBlocks = Math.ceil(Math.max(0, projects - pricing.includedProjects) / 500);
  const extraGb = Math.max(0, storageGb - Math.round(pricing.includedStorageMb / 1024));
  const extraAi = Math.max(0, ai - pricing.includedAi);

  const breakdown = [
    { label: `Base (${pricing.includedSeats} seats, ${pricing.includedProjects} projects, ${Math.round(pricing.includedStorageMb / 1024)} GB, ${pricing.includedAi} AI)`, cents: pricing.baseMonthlyCents },
    ...(extraSeats ? [{ label: `${extraSeats} extra seats × $${(pricing.perSeatCents / 100).toFixed(2)}`, cents: extraSeats * pricing.perSeatCents }] : []),
    ...(projectBlocks ? [{ label: `${projectBlocks * 500} extra projects`, cents: projectBlocks * pricing.per500ProjectsCents }] : []),
    ...(extraGb > 0 ? [{ label: `${extraGb} extra GB`, cents: Math.ceil(extraGb * pricing.perGbCents) }] : []),
    ...(extraAi > 0 ? [{ label: `${extraAi} extra AI requests`, cents: Math.ceil((extraAi / 1000) * pricing.per1000AiCents) }] : []),
  ];
  const subtotal = breakdown.reduce((sum, line) => sum + line.cents, 0);
  const discountPct = seats >= 25 ? pricing.volumeDiscount25SeatsPct : seats >= 10 ? pricing.volumeDiscount10SeatsPct : 0;
  const monthlyCents = Math.max(0, Math.round(subtotal * (1 - discountPct / 100)));

  // Conservative variable cost estimate used only for the floor. Infra $7,
  // support, per-seat overhead, storage at Firebase rates, AI at a flash-model
  // estimate and a small per-project overhead.
  const costCents = 700 + 500 + seats * 40 + projects * 0.5 + storageGb * 3 + ai * 0.3;
  const floorCents = Math.ceil(costCents / (1 - pricing.minimumGrossMarginPct / 100 - 0.06));

  return { baseCents: subtotal, monthlyCents, discountPct, floorCents, belowFloor: monthlyCents < floorCents, breakdown };
}

export interface OrganizationDashboard {
  org: Organization;
  members: Array<OrganizationMember & { name: string; email: string; avatarUrl: string | null }>;
  subscription: Subscription | null;
  activeCode: JoinCode | null;
  isManager: boolean;
  quote: OrgQuote | null;
  seatsUsed: number;
  /** AI assists used by this organization's members since the 1st of the month. */
  aiUsage: { requests: number; costCents: number };
  /** Most recent owner/manager-visible audit rows, from explicit member ids only. */
  audit: AuditLog[];
}

/** Smallest tenant unit: users are only resolvable from an explicit id list. */
export async function usersByIds(ids: string[]): Promise<User[]> {
  const store = getStore();
  const unique = Array.from(new Set(ids.filter(Boolean)));
  const rows: User[] = [];
  for (let i = 0; i < unique.length; i += 30) {
    const chunk = unique.slice(i, i + 30);
    rows.push(...(await store.collection<User>("users").find({ where: { id: { op: "in", value: chunk } } })));
  }
  return rows;
}

export async function getOrganizationForUser(user: User): Promise<Organization | null> {
  if (!user.orgId) return null;
  const org = await getStore().collection<Organization>("organizations").get(user.orgId);
  // Institutions share the collection but are a different tenant type and must
  // never render inside the organization console.
  return org && org.plan === "organization" ? org : null;
}

export async function getOrganizationDashboard(user: User): Promise<OrganizationDashboard | null> {
  const org = await getOrganizationForUser(user);
  if (!org) return null;
  const db = getStore();
  const [members, subscription, codes, pricing] = await Promise.all([
    db.collection<OrganizationMember>("org_members").find({ where: { orgId: org.id } }),
    org.subscriptionId ? db.collection<Subscription>("subscriptions").get(org.subscriptionId) : Promise.resolve(null),
    db.collection<JoinCode>("join_codes").find({ where: { targetId: org.id, scope: "organization", active: true } }),
    orgPricing(),
  ]);
  const users = await usersByIds(members.map((member) => member.userId));
  const byId = new Map(users.map((row) => [row.id, row]));
  const active = members.filter((member) => member.status === "active");

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const memberIds = members.filter((member) => member.status !== "removed").map((member) => member.userId);
  const aiRows: AiUsage[] = [];
  for (let i = 0; i < memberIds.length; i += 30) {
    const chunk = memberIds.slice(i, i + 30);
    aiRows.push(
      ...(await db.collection<AiUsage>("ai_usage").find({
        where: {
          userId: { op: "in", value: chunk },
          ok: true,
          createdAt: { op: ">=", value: monthStart },
        },
      }))
    );
  }
  const aiUsage = {
    requests: aiRows.length,
    costCents: aiRows.reduce((sum, row) => sum + (row.costCents ?? 0), 0),
  };
  const auditRows: AuditLog[] = [];
  for (let i = 0; i < memberIds.length; i += 30) {
    const chunk = memberIds.slice(i, i + 30);
    auditRows.push(
      ...(await db.collection<AuditLog>("audit_logs").find({
        where: { actorId: { op: "in", value: chunk } },
        orderBy: { field: "createdAt", direction: "desc" },
        limit: 25,
      }))
    );
  }
  const audit = auditRows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30);
  const isManager = org.ownerId === user.id || user.orgRole === "owner" || user.orgRole === "admin";
  return {
    org,
    members: members
      .filter((member) => member.status !== "removed")
      .map((member) => ({
        ...member,
        name: byId.get(member.userId)?.name ?? "Member",
        email: byId.get(member.userId)?.email ?? "",
        avatarUrl: byId.get(member.userId)?.avatarUrl ?? null,
      })),
    subscription: subscription ?? null,
    activeCode: codes.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null,
    isManager,
    quote: pricing
      ? quoteOrganization(
          {
            seats: org.seatLimit ?? pricing.includedSeats,
            projects: org.projectsIncluded ?? pricing.includedProjects,
            storageGb: Math.round((org.storageMb ?? pricing.includedStorageMb) / 1024),
            aiPerMonth: org.aiPerMonth ?? pricing.includedAi,
          },
          pricing
        )
      : null,
    seatsUsed: active.length,
    aiUsage,
    audit,
  };
}

export async function createOrganization(
  user: User,
  input: OrgConfig & { name: string; verifiedDomain?: string | null; matricules?: string[] }
): Promise<Organization> {
  if (user.orgId) {
    const existing = await getStore().collection<Organization>("organizations").get(user.orgId);
    if (existing && existing.plan === "organization") {
      throw new AppError("You already belong to an organization.", { status: 409 });
    }
    if (existing && existing.plan === "institution") {
      throw new AppError("You are a member of an institution. Leave it before creating an organization.", { status: 409 });
    }
  }
  const pricing = await orgPricing();
  if (!pricing) throw new AppError("Organization pricing is not configured.", { status: 503 });
  const quote = quoteOrganization(input, pricing);
  if (quote.monthlyCents < quote.floorCents) {
    throw new AppError("That configuration is below the minimum viable price. Increase seats or limits.", { status: 422 });
  }
  const now = nowIso();
  const org: Organization = {
    id: crypto.randomUUID(),
    name: input.name.trim().slice(0, 120),
    slug: `${input.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}-${randomCode(4).toLowerCase()}`,
    ownerId: user.id,
    plan: "organization",
    memberIds: [user.id],
    status: "pending",
    seatLimit: Math.max(1, input.seats),
    usedSeats: 1,
    storageMb: Math.round(Math.max(0, input.storageGb) * 1024),
    aiPerMonth: Math.max(0, input.aiPerMonth),
    projectsIncluded: Math.max(1, input.projects),
    priceMonthlyCents: quote.monthlyCents,
    verifiedDomain: input.verifiedDomain?.trim().toLowerCase() || null,
    matricules: (input.matricules ?? []).map((value) => value.trim()).filter(Boolean).slice(0, 500),
    labels: { member: "Member", supervisor: "Supervisor", teamLead: "Team lead", project: "Project" },
    nextInvoiceAt: null,
    subscriptionId: null,
    createdAt: now,
    updatedAt: now,
  };
  const db = getStore();
  await db.collection<Organization>("organizations").insert(org);
  await db.collection<OrganizationMember>("org_members").insert({
    id: crypto.randomUUID(),
    orgId: org.id,
    userId: user.id,
    role: "owner",
    title: "Owner",
    status: "active",
    invitedBy: null,
    joinedAt: now,
    createdAt: now,
    updatedAt: now,
  });
  await db.collection<User>("users").update(user.id, { orgId: org.id, orgRole: "owner", updatedAt: now });
  await logAudit({ actor: user, action: "organization.created", targetType: "organization", targetId: org.id, meta: { monthlyCents: quote.monthlyCents } });
  return org;
}

export async function updateOrganizationConfig(user: User, orgId: string, input: OrgConfig): Promise<Organization> {
  const db = getStore();
  const org = await db.collection<Organization>("organizations").get(orgId);
  if (!org) throw new AppError("Organization not found.", { status: 404 });
  if (org.ownerId !== user.id) throw new AppError("Only the owner can change organization pricing.", { status: 403 });
  const pricing = await orgPricing();
  if (!pricing) throw new AppError("Organization pricing is not configured.", { status: 503 });
  if (input.seats < (org.usedSeats ?? 1)) {
    throw new AppError(`You already have ${org.usedSeats} active members. Remove members before reducing seats.`, { status: 422 });
  }
  const quote = quoteOrganization(input, pricing);
  if (quote.monthlyCents < quote.floorCents) {
    throw new AppError("That configuration is below the minimum viable price.", { status: 422 });
  }
  const updated = (await db.collection<Organization>("organizations").update(org.id, {
    seatLimit: input.seats,
    projectsIncluded: input.projects,
    storageMb: Math.round(input.storageGb * 1024),
    aiPerMonth: input.aiPerMonth,
    priceMonthlyCents: quote.monthlyCents,
    updatedAt: nowIso(),
  }))!;
  await logAudit({ actor: user, action: "organization.config_updated", targetType: "organization", targetId: org.id, meta: { ...input, monthlyCents: quote.monthlyCents } });
  return updated;
}

export async function updateOrganizationProfile(
  user: User,
  orgId: string,
  input: { name?: string; verifiedDomain?: string | null; matricules?: string[]; labels?: Organization["labels"]; logoDataUrl?: string | null }
): Promise<Organization> {
  const org = await getStore().collection<Organization>("organizations").get(orgId);
  if (!org) throw new AppError("Organization not found.", { status: 404 });
  if (org.ownerId !== user.id && user.orgRole !== "admin") {
    throw new AppError("Only an owner or admin can edit the organization.", { status: 403 });
  }
  const patch: Partial<Organization> = { updatedAt: nowIso() };
  if (input.name?.trim()) patch.name = input.name.trim().slice(0, 120);
  if (input.verifiedDomain !== undefined) patch.verifiedDomain = input.verifiedDomain?.trim().toLowerCase() || null;
  if (input.matricules) patch.matricules = input.matricules.map((v) => v.trim()).filter(Boolean).slice(0, 500);
  if (input.labels) patch.labels = input.labels;
  if (input.logoDataUrl !== undefined) {
    if (input.logoDataUrl && !/^data:image\/(png|jpeg|webp);base64,/i.test(input.logoDataUrl)) {
      throw new AppError("Upload a PNG, JPEG or WebP logo.", { status: 422 });
    }
    patch.logoDataUrl = input.logoDataUrl || null;
  }
  const updated = (await getStore().collection<Organization>("organizations").update(orgId, patch))!;
  await logAudit({ actor: user, action: "organization.profile_updated", targetType: "organization", targetId: orgId });
  return updated;
}

export async function rotateOrganizationJoinCode(user: User, orgId: string): Promise<{ code: string; expiresAt: string }> {
  const db = getStore();
  const org = await db.collection<Organization>("organizations").get(orgId);
  if (!org) throw new AppError("Organization not found.", { status: 404 });
  if (org.ownerId !== user.id && user.orgRole !== "admin") {
    throw new AppError("Only an owner or admin can create a join code.", { status: 403 });
  }
  const existing = await db.collection<JoinCode>("join_codes").find({ where: { targetId: orgId, scope: "organization", active: true } });
  for (const code of existing) {
    await db.collection<JoinCode>("join_codes").update(code.id, { active: false, updatedAt: nowIso() });
  }
  const now = nowIso();
  const expiresAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
  const code = randomCode(8);
  await db.collection<JoinCode>("join_codes").insert({
    id: crypto.randomUUID(),
    scope: "organization",
    targetId: orgId,
    codeHash: hashCode(code),
    codePreview: code.slice(-4),
    createdBy: user.id,
    expiresAt,
    maxUses: Math.max(1, (org.seatLimit ?? 1) - (org.usedSeats ?? 1)),
    uses: 0,
    active: true,
    usedAt: null,
    usedBy: null,
    createdAt: now,
    updatedAt: now,
  });
  await db.collection<Organization>("organizations").update(orgId, { joinCodeExpiresAt: expiresAt, updatedAt: now });
  await logAudit({ actor: user, action: "organization.join_code_rotated", targetType: "organization", targetId: orgId });
  return { code, expiresAt };
}

export async function findActiveOrgCode(code: string): Promise<{ org: Organization; record: JoinCode } | null> {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(normalized)) return null;
  const rows = await getStore()
    .collection<JoinCode>("join_codes")
    .find({ where: { codeHash: hashCode(normalized), scope: "organization", active: true }, limit: 1 });
  const record = rows[0];
  if (!record) return null;
  if (new Date(record.expiresAt).getTime() <= Date.now()) return null;
  if (record.maxUses > 0 && record.uses >= record.maxUses) return null;
  const org = await getStore().collection<Organization>("organizations").get(record.targetId);
  if (!org || org.status === "suspended") return null;
  return { org, record };
}

export async function previewOrganizationJoin(code: string): Promise<{ org: Organization; memberCount: number } | null> {
  const found = await findActiveOrgCode(code);
  if (!found) return null;
  return { org: found.org, memberCount: (found.org.usedSeats ?? 1) };
}

export async function joinOrganization(
  user: User,
  code: string,
  matricule?: string
): Promise<{ org: Organization; pending: boolean }> {
  const found = await findActiveOrgCode(code);
  if (!found) throw new AppError("That code is not valid, has expired, or has no seats left.", { status: 404 });
  const { org, record } = found;
  if (org.ownerId === user.id || user.orgId === org.id) return { org, pending: false };
  const needsApproval = org.plan === "institution" && (org.joinPolicy ?? "approval") === "approval";
  if ((org.usedSeats ?? 0) >= (org.seatLimit ?? 0)) {
    throw new AppError("This organization has no seats left. Ask the owner to add seats.", { status: 409 });
  }
  const domain = user.email.split("@")[1]?.toLowerCase() ?? "";
  const domainOk = Boolean(org.verifiedDomain && domain === org.verifiedDomain);
  const matriculeOk = Boolean(
    matricule && (org.matricules ?? []).some((value) => value.toLowerCase() === matricule.trim().toLowerCase())
  );
  if (org.verifiedDomain && !domainOk && !matriculeOk) {
    throw new AppError(
      matricule
        ? "That matricule is not on the organization list."
        : `This organization requires a ${org.verifiedDomain} email address or a registered matricule.`,
      { status: 403 }
    );
  }
  const db = getStore();
  const now = nowIso();
  const existing = await db
    .collection<OrganizationMember>("org_members")
    .find({ where: { orgId: org.id, userId: user.id }, limit: 1 });
  if (existing[0]) {
    await db.collection<OrganizationMember>("org_members").update(existing[0].id, {
      status: needsApproval ? "invited" : "active",
      kind: needsApproval ? "student" : existing[0].kind,
      joinedAt: now,
      updatedAt: now,
    });
  } else {
    await db.collection<OrganizationMember>("org_members").insert({
      id: crypto.randomUUID(),
      orgId: org.id,
      userId: user.id,
      role: "member",
      title: null,
      status: needsApproval ? "invited" : "active",
      ...(needsApproval ? { kind: "student" as const } : {}),
      invitedBy: record.createdBy,
      joinedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  }
  if (!needsApproval) {
    const memberIds = Array.from(new Set([...(org.memberIds ?? []), user.id]));
    await db.collection<Organization>("organizations").update(org.id, {
      memberIds,
      usedSeats: Math.min(org.seatLimit ?? memberIds.length, memberIds.length),
      updatedAt: now,
    });
    await db.collection<User>("users").update(user.id, { orgId: org.id, orgRole: "member", updatedAt: now });
  }
  await db.collection<JoinCode>("join_codes").update(record.id, {
    uses: record.uses + 1,
    usedAt: now,
    usedBy: user.id,
    active: record.maxUses > 0 && record.uses + 1 >= record.maxUses ? false : record.active,
    updatedAt: now,
  });
  if (needsApproval) {
    const admins = await db
      .collection<OrganizationMember>("org_members")
      .find({ where: { orgId: org.id, role: "admin", status: "active" } });
    const notifyIds = Array.from(new Set([org.ownerId, ...admins.map((row) => row.userId)]));
    for (const adminId of notifyIds) {
      await notify({
        userId: adminId,
        type: "institution",
        title: "New join request",
        body: `${user.name} asked to join ${org.name}. Approve or decline it in the institution console.`,
        href: "/app/institution",
        actorId: user.id,
        dedupeKey: `org-request:${org.id}:${user.id}`,
      });
    }
  } else {
    await notify({
      userId: org.ownerId,
      type: "team",
      title: "A member joined your organization",
      body: `${user.name} joined ${org.name} with a join code.`,
      href: "/app/organization",
      actorId: user.id,
      dedupeKey: `org-join:${org.id}:${user.id}`,
    });
  }
  await logAudit({
    actor: user,
    action: needsApproval ? "institution.join_requested" : "organization.joined",
    targetType: "organization",
    targetId: org.id,
  });
  return { org, pending: needsApproval };
}

export async function setOrganizationMemberRole(
  user: User,
  orgId: string,
  memberId: string,
  role: OrganizationMember["role"],
  title?: string
): Promise<void> {
  const db = getStore();
  const org = await db.collection<Organization>("organizations").get(orgId);
  if (!org) throw new AppError("Organization not found.", { status: 404 });
  if (org.ownerId !== user.id && user.orgRole !== "admin") {
    throw new AppError("Only an owner or admin can change roles.", { status: 403 });
  }
  const member = await db.collection<OrganizationMember>("org_members").get(memberId);
  if (!member || member.orgId !== orgId) throw new AppError("Member not found.", { status: 404 });
  if (member.userId === org.ownerId) throw new AppError("The owner's role cannot be changed.", { status: 409 });
  if (role === "owner") throw new AppError("Transfer of ownership is not supported here.", { status: 409 });
  await db.collection<OrganizationMember>("org_members").update(memberId, {
    role,
    title: title?.trim().slice(0, 80) || member.title || null,
    updatedAt: nowIso(),
  });
  const target = await db.collection<User>("users").get(member.userId);
  if (target) {
    await db.collection<User>("users").update(target.id, {
      orgRole: role === "member" ? "member" : role === "supervisor" ? "supervisor" : "admin",
      updatedAt: nowIso(),
    });
  }
  if (role === "supervisor") {
    const supervisorIds = Array.from(new Set([...(org.supervisorIds ?? []), member.userId]));
    await db.collection<Organization>("organizations").update(orgId, { supervisorIds, updatedAt: nowIso() });
  }
  await logAudit({ actor: user, action: "organization.member_role", targetType: "organization", targetId: orgId, meta: { memberId, role } });
}

export async function removeOrganizationMember(
  user: User,
  orgId: string,
  memberId: string,
  input: { reasons: string[]; note: string }
): Promise<void> {
  const db = getStore();
  const org = await db.collection<Organization>("organizations").get(orgId);
  if (!org) throw new AppError("Organization not found.", { status: 404 });
  if (org.ownerId !== user.id && user.orgRole !== "admin") {
    throw new AppError("Only an owner or admin can remove members.", { status: 403 });
  }
  const member = await db.collection<OrganizationMember>("org_members").get(memberId);
  if (!member || member.orgId !== orgId) throw new AppError("Member not found.", { status: 404 });
  if (member.userId === org.ownerId) throw new AppError("The owner cannot be removed.", { status: 409 });
  const labels = removalReasonLabels(input.reasons);
  const note = input.note.trim();
  if (labels.length === 0) throw new AppError("Select at least one reason for removing the member.", { status: 422 });
  if (!note) throw new AppError("Add a short explanation for the member.", { status: 422 });
  const now = nowIso();
  await db.collection<OrganizationMember>("org_members").update(memberId, {
    status: "removed",
    removalReasons: labels,
    updatedAt: now,
  });
  await db.collection<Organization>("organizations").update(orgId, {
    memberIds: (org.memberIds ?? []).filter((id) => id !== member.userId),
    usedSeats: Math.max(1, (org.usedSeats ?? 1) - 1),
    supervisorIds: (org.supervisorIds ?? []).filter((id) => id !== member.userId),
    updatedAt: now,
  });
  const target = await db.collection<User>("users").get(member.userId);
  if (target && target.orgId === orgId) {
    await db.collection<User>("users").update(target.id, { orgId: null, orgRole: null, updatedAt: now });
  }
  await logAudit({ actor: user, action: "organization.member_removed", targetType: "organization", targetId: orgId, meta: { memberId } });
  await recordMembershipEvent(user, {
    scope: "organization",
    action: "remove",
    subjectUserId: member.userId,
    scopeName: org.name,
    reasons: labels,
    note,
    orgId,
    role: member.role,
  });
}
const personalKey = (userId: string) => `personal:${userId}`;

/** A private workspace row used to scope personal projects. Not a billing plan. */
export async function ensurePersonalOrg(user: User): Promise<Organization> {
  const store = getStore();
  const existing = await store
    .collection<Organization>("organizations")
    .find({ where: { ownerId: user.id, plan: "personal" }, limit: 1 });
  if (existing[0]) return existing[0];
  const now = nowIso();
  const org: Organization = {
    id: crypto.randomUUID(),
    name: `${user.name.split(/\s+/)[0]}'s workspace`,
    slug: personalKey(user.id),
    ownerId: user.id,
    plan: "personal",
    memberIds: [user.id],
    logoDataUrl: null,
    createdAt: now,
    updatedAt: now,
  };
  await store.collection<Organization>("organizations").insert(org);
  return org;
}

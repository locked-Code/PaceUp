import { createHash, randomBytes, randomInt } from "node:crypto";
import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso } from "@/lib/utils";
import { notify, notifyMany } from "@/lib/notify";
import { sendMail, layout, button, appUrl } from "@/lib/mail";
import { logAudit } from "@/server/access";
import { listUserProjects, logActivity } from "@/server/services/projects";
import { usersByIds } from "./organizations";
import type {
  InstitutionCohort,
  InstitutionGroup,
  InstitutionInvite,
  InstitutionMemberKind,
  Organization,
  OrganizationMember,
  Project,
  ProjectMember,
  User,
} from "@/lib/types";

export const INSTITUTION_PRICING = {
  baseMonthlyCents: 39_900,
  includedStudents: 500,
  extraBlockStudents: 500,
  extraBlockCents: 9_900,
  includedLecturers: 50,
  includedStorageMb: 50 * 1024,
  includedAiPerMonth: 5_000,
} as const;

export function institutionMonthlyCents(studentLimit: number): number {
  const extraBlocks = Math.ceil(Math.max(0, studentLimit - INSTITUTION_PRICING.includedStudents) / INSTITUTION_PRICING.extraBlockStudents);
  return INSTITUTION_PRICING.baseMonthlyCents + extraBlocks * INSTITUTION_PRICING.extraBlockCents;
}

export async function getInstitutionForUser(user: User): Promise<Organization | null> {
  const db = getStore();
  if (user.orgId) {
    const org = await db.collection<Organization>("organizations").get(user.orgId);
    if (org && org.plan === "institution") return org;
  }
  const owned = await db
    .collection<Organization>("organizations")
    .find({ where: { ownerId: user.id, plan: "institution" }, limit: 1 });
  return owned[0] ?? null;
}

function normalizeKind(member: OrganizationMember): InstitutionMemberKind {
  if (member.kind) return member.kind;
  if (member.role === "supervisor") return "lecturer";
  if (member.role === "owner" || member.role === "admin") return "staff";
  return "student";
}

async function requireInstitution(user: User, orgId: string): Promise<{ org: Organization; membership: OrganizationMember | null }> {
  const db = getStore();
  const org = await db.collection<Organization>("organizations").get(orgId);
  if (!org || org.plan !== "institution") throw new AppError("Institution not found.", { status: 404 });
  const rows = await db
    .collection<OrganizationMember>("org_members")
    .find({ where: { orgId, userId: user.id }, limit: 1 });
  const membership = rows[0] ?? null;
  const isOwner = org.ownerId === user.id;
  if (!isOwner && (!membership || membership.status !== "active")) {
    throw new AppError("You do not have access to this institution.", { status: 403 });
  }
  return { org, membership };
}

function isManager(org: Organization, user: User, membership: OrganizationMember | null): boolean {
  return org.ownerId === user.id || membership?.role === "owner" || membership?.role === "admin";
}

function isLecturer(org: Organization, user: User, membership: OrganizationMember | null): boolean {
  return isManager(org, user, membership) || membership?.role === "supervisor" || membership?.kind === "lecturer";
}

export interface InstitutionMemberRow extends OrganizationMember {
  name: string;
  email: string;
  avatarUrl: string | null;
  kind: InstitutionMemberKind;
  cohortName: string | null;
  groupName: string | null;
}

export interface InstitutionDashboard {
  org: Organization;
  members: InstitutionMemberRow[];
  cohorts: InstitutionCohort[];
  groups: InstitutionGroup[];
  invites: InstitutionInvite[];
  code: { code: string; expiresAt: string } | null;
  projects: Array<{ id: string; title: string; role: string; memberCount: number }>;
  isManager: boolean;
  isLecturer: boolean;
  students: number;
  lecturers: number;
  pendingCount: number;
  studentLimit: number;
  lecturerLimit: number;
  monthlyCents: number;
}

export async function getInstitutionDashboard(user: User): Promise<InstitutionDashboard | null> {
  const org = await getInstitutionForUser(user);
  if (!org) return null;
  const db = getStore();
  const [rows, cohorts, groups, invites, codes, projects] = await Promise.all([
    db.collection<OrganizationMember>("org_members").find({ where: { orgId: org.id } }),
    db.collection<InstitutionCohort>("institution_cohorts").find({ where: { orgId: org.id }, orderBy: { field: "order" } }),
    db.collection<InstitutionGroup>("institution_groups").find({ where: { orgId: org.id }, orderBy: { field: "order" } }),
    db.collection<InstitutionInvite>("institution_invites").find({ where: { orgId: org.id } }),
    db.collection<any>("join_codes").find({ where: { targetId: org.id, scope: "organization", active: true } }),
    listUserProjects(user.id),
  ]);
  const users = await usersByIds(rows.map((row) => row.userId));
  const userById = new Map(users.map((row) => [row.id, row]));
  const cohortById = new Map(cohorts.map((row) => [row.id, row]));
  const groupById = new Map(groups.map((row) => [row.id, row]));
  const membership = rows.find((row) => row.userId === user.id) ?? null;
  const memberRows: InstitutionMemberRow[] = rows
    .filter((row) => row.status !== "removed")
    .map((row) => {
      const kind = normalizeKind(row);
      return {
        ...row,
        kind,
        name: userById.get(row.userId)?.name ?? "Member",
        email: userById.get(row.userId)?.email ?? "",
        avatarUrl: userById.get(row.userId)?.avatarUrl ?? null,
        cohortName: row.cohortId ? cohortById.get(row.cohortId)?.name ?? null : null,
        groupName: row.groupId ? groupById.get(row.groupId)?.name ?? null : null,
      };
    });
  const active = memberRows.filter((row) => row.status === "active");
  const studentLimit = org.studentLimit ?? INSTITUTION_PRICING.includedStudents;
  const lecturerLimit = org.lecturerLimit ?? INSTITUTION_PRICING.includedLecturers;

  return {
    org,
    members: memberRows.sort((a, b) => a.name.localeCompare(b.name)),
    cohorts,
    groups,
    invites: invites
      .filter((row) => row.status === "pending")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    code: codes[0] ? { code: `••••${codes[0].codePreview ?? ""}`, expiresAt: codes[0].expiresAt } : null,
    projects: projects
      .slice(0, 60)
      .map((project) => ({ id: project.id, title: project.title, role: project.ownerId === user.id ? "owner" : "member", memberCount: project.memberCount })),
    isManager: isManager(org, user, membership),
    isLecturer: isLecturer(org, user, membership),
    students: active.filter((row) => row.kind === "student").length,
    lecturers: active.filter((row) => row.kind === "lecturer").length,
    pendingCount: memberRows.filter((row) => row.status === "invited").length,
    studentLimit,
    lecturerLimit,
    monthlyCents: institutionMonthlyCents(studentLimit),
  };
}

export async function createInstitution(
  user: User,
  input: { name: string; studentLimit: number; verifiedDomain?: string | null; matricules?: string[] }
): Promise<Organization> {
  if (await getInstitutionForUser(user)) throw new AppError("You already manage an institution.", { status: 409 });
  if (user.orgId) throw new AppError("Leave your current organization before creating an institution.", { status: 409 });
  const db = getStore();
  const now = nowIso();
  const studentLimit = Math.max(1, Math.min(50_000, Math.round(input.studentLimit)));
  const lecturerLimit = INSTITUTION_PRICING.includedLecturers;
  const org: Organization = {
    id: crypto.randomUUID(),
    name: input.name.trim().slice(0, 120),
    slug: `${input.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}-${randomBytes(2).toString("hex")}`,
    ownerId: user.id,
    plan: "institution",
    memberIds: [user.id],
    status: "pending",
    seatLimit: studentLimit + lecturerLimit,
    usedSeats: 1,
    storageMb: INSTITUTION_PRICING.includedStorageMb,
    aiPerMonth: INSTITUTION_PRICING.includedAiPerMonth,
    projectsIncluded: 1_000,
    priceMonthlyCents: institutionMonthlyCents(studentLimit),
    verifiedDomain: input.verifiedDomain?.trim().toLowerCase() || null,
    matricules: (input.matricules ?? []).map((value) => value.trim()).filter(Boolean).slice(0, 5_000),
    labels: { member: "Student", supervisor: "Lecturer", teamLead: "Group lead", project: "Course project" },
    studentLimit,
    lecturerLimit,
    joinPolicy: "approval",
    nextInvoiceAt: null,
    subscriptionId: null,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<Organization>("organizations").insert(org);
  await db.collection<OrganizationMember>("org_members").insert({
    id: crypto.randomUUID(),
    orgId: org.id,
    userId: user.id,
    role: "owner",
    title: "Institution owner",
    status: "active",
    kind: "staff",
    invitedBy: null,
    joinedAt: now,
    createdAt: now,
    updatedAt: now,
  });
  await db.collection<User>("users").update(user.id, { orgId: org.id, orgRole: "owner", updatedAt: now });
  await logAudit({
    actor: user,
    action: "institution.created",
    targetType: "organization",
    targetId: org.id,
    meta: { monthlyCents: org.priceMonthlyCents, studentLimit },
  });
  return org;
}

export async function updateInstitutionSettings(
  user: User,
  orgId: string,
  input: {
    name?: string;
    joinPolicy?: "auto" | "approval";
    studentLimit?: number;
    verifiedDomain?: string | null;
    matricules?: string[];
    logoDataUrl?: string | null;
  }
): Promise<Organization> {
  const { org, membership } = await requireInstitution(user, orgId);
  if (!isManager(org, user, membership)) throw new AppError("Only an owner or admin can change institution settings.", { status: 403 });
  const patch: Partial<Organization> = { updatedAt: nowIso() };
  if (input.name?.trim()) patch.name = input.name.trim().slice(0, 120);
  if (input.joinPolicy) patch.joinPolicy = input.joinPolicy;
  if (input.verifiedDomain !== undefined) patch.verifiedDomain = input.verifiedDomain?.trim().toLowerCase() || null;
  if (input.matricules) patch.matricules = input.matricules.map((v) => v.trim()).filter(Boolean).slice(0, 5_000);
  if (input.logoDataUrl !== undefined) {
    if (input.logoDataUrl && !/^data:image\/(png|jpeg|webp);base64,/i.test(input.logoDataUrl)) {
      throw new AppError("Upload a PNG, JPEG or WebP logo.", { status: 422 });
    }
    patch.logoDataUrl = input.logoDataUrl || null;
  }
  if (input.studentLimit) {
    const studentLimit = Math.max(1, Math.min(50_000, Math.round(input.studentLimit)));
    patch.studentLimit = studentLimit;
    patch.priceMonthlyCents = institutionMonthlyCents(studentLimit);
    patch.seatLimit = studentLimit + (org.lecturerLimit ?? INSTITUTION_PRICING.includedLecturers);
  }
  const updated = (await getStore().collection<Organization>("organizations").update(orgId, patch))!;
  await logAudit({ actor: user, action: "institution.settings_updated", targetType: "organization", targetId: orgId });
  return updated;
}

/* --------------------------------- Cohorts -------------------------------- */

export async function createCohort(
  user: User,
  orgId: string,
  input: { name: string; term?: string; description?: string }
): Promise<InstitutionCohort> {
  const { org, membership } = await requireInstitution(user, orgId);
  if (!isLecturer(org, user, membership)) throw new AppError("Only lecturers can create cohorts.", { status: 403 });
  const db = getStore();
  const existing = await db.collection<InstitutionCohort>("institution_cohorts").find({ where: { orgId } });
  const now = nowIso();
  const cohort: InstitutionCohort = {
    id: crypto.randomUUID(),
    orgId,
    name: input.name.trim().slice(0, 80),
    term: input.term?.trim().slice(0, 40) || null,
    description: input.description?.trim().slice(0, 500) || null,
    order: existing.length,
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<InstitutionCohort>("institution_cohorts").insert(cohort);
  await logAudit({ actor: user, action: "institution.cohort_created", targetType: "organization", targetId: orgId, meta: { cohortId: cohort.id } });
  return cohort;
}

export async function deleteCohort(user: User, orgId: string, cohortId: string): Promise<void> {
  const { org, membership } = await requireInstitution(user, orgId);
  if (!isManager(org, user, membership)) throw new AppError("Only an owner or admin can delete cohorts.", { status: 403 });
  const db = getStore();
  const cohort = await db.collection<InstitutionCohort>("institution_cohorts").get(cohortId);
  if (!cohort || cohort.orgId !== orgId) throw new AppError("Cohort not found.", { status: 404 });
  const members = await db.collection<OrganizationMember>("org_members").find({ where: { orgId, cohortId } });
  for (const member of members) {
    await db.collection<OrganizationMember>("org_members").update(member.id, { cohortId: null, groupId: null, updatedAt: nowIso() });
  }
  const groups = await db.collection<InstitutionGroup>("institution_groups").find({ where: { orgId, cohortId } });
  for (const group of groups) await db.collection<InstitutionGroup>("institution_groups").remove(group.id);
  await db.collection<InstitutionCohort>("institution_cohorts").remove(cohortId);
  await logAudit({ actor: user, action: "institution.cohort_deleted", targetType: "organization", targetId: orgId, meta: { cohortId } });
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Random grouping is deliberately random: members are shuffled with a
 * cryptographic RNG before being split, so no alphabetical or enrolment order
 * leaks into group membership. Leftovers stay ungrouped for manual placement.
 */
export async function randomGroupCohort(
  user: User,
  orgId: string,
  cohortId: string,
  input: { size: number; mode: "fill" | "all" }
): Promise<{ groups: number; placed: number }> {
  const { org, membership } = await requireInstitution(user, orgId);
  if (!isLecturer(org, user, membership)) throw new AppError("Only lecturers can group students.", { status: 403 });
  const db = getStore();
  const cohort = await db.collection<InstitutionCohort>("institution_cohorts").get(cohortId);
  if (!cohort || cohort.orgId !== orgId) throw new AppError("Cohort not found.", { status: 404 });
  const allMembers = await db
    .collection<OrganizationMember>("org_members")
    .find({ where: { orgId, cohortId, status: "active" } });
  const students = allMembers.filter((row) => normalizeKind(row) === "student");
  if (students.length === 0) throw new AppError("This cohort has no active students yet.", { status: 422 });
  const size = Math.max(2, Math.min(50, Math.round(input.size || 4)));

  let existingGroups = await db
    .collection<InstitutionGroup>("institution_groups")
    .find({ where: { orgId, cohortId }, orderBy: { field: "order" } });

  if (input.mode === "all") {
    for (const group of existingGroups) {
      await db.collection<InstitutionGroup>("institution_groups").remove(group.id);
    }
    existingGroups = [];
    await Promise.all(
      students.map((student) => db.collection<OrganizationMember>("org_members").update(student.id, { groupId: null, updatedAt: nowIso() }))
    );
  }

  const pool = shuffle(students.filter((student) => input.mode === "all" || !student.groupId));
  if (pool.length === 0) throw new AppError("Every student is already in a group. Use “Regroup everyone” to shuffle again.", { status: 409 });

  const groupCount = Math.ceil(pool.length / size);
  const created: InstitutionGroup[] = [];
  for (let i = 0; i < groupCount; i++) {
    const now = nowIso();
    const group: InstitutionGroup = {
      id: crypto.randomUUID(),
      orgId,
      cohortId,
      name: `Group ${existingGroups.length + i + 1}`,
      order: existingGroups.length + i,
      createdBy: user.id,
      createdAt: now,
      updatedAt: now,
    };
    await db.collection<InstitutionGroup>("institution_groups").insert(group);
    created.push(group);
  }

  for (let i = 0; i < pool.length; i++) {
    const group = created[Math.floor(i / size)];
    await db.collection<OrganizationMember>("org_members").update(pool[i].id, {
      groupId: group.id,
      updatedAt: nowIso(),
    });
    await notify({
      userId: pool[i].userId,
      type: "institution",
      title: `You are in ${group.name}`,
      body: `${user.name} placed you in ${group.name} for ${cohort.name}. Groups are assigned randomly.`,
      href: "/app/institution",
      actorId: user.id,
      dedupeKey: `group:${group.id}:${pool[i].userId}`,
    });
  }

  await logAudit({
    actor: user,
    action: "institution.grouped",
    targetType: "organization",
    targetId: orgId,
    meta: { cohortId, groups: created.length, placed: pool.length, mode: input.mode },
  });
  return { groups: created.length, placed: pool.length };
}

export async function setMemberGroup(
  user: User,
  orgId: string,
  memberId: string,
  groupId: string | null
): Promise<void> {
  const { org, membership } = await requireInstitution(user, orgId);
  if (!isLecturer(org, user, membership)) throw new AppError("Only lecturers can move students between groups.", { status: 403 });
  const db = getStore();
  const member = await db.collection<OrganizationMember>("org_members").get(memberId);
  if (!member || member.orgId !== orgId) throw new AppError("Member not found.", { status: 404 });
  if (groupId) {
    const group = await db.collection<InstitutionGroup>("institution_groups").get(groupId);
    if (!group || group.orgId !== orgId) throw new AppError("Group not found.", { status: 404 });
    if (member.cohortId && group.cohortId !== member.cohortId) throw new AppError("That group belongs to another cohort.", { status: 422 });
  }
  await db.collection<OrganizationMember>("org_members").update(memberId, { groupId, updatedAt: nowIso() });
  await logAudit({ actor: user, action: "institution.member_moved", targetType: "organization", targetId: orgId, meta: { memberId, groupId } });
}

/* --------------------------------- Invites -------------------------------- */

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function inviteInstitutionMembers(
  user: User,
  orgId: string,
  input: { emails: string[]; kind: "student" | "lecturer"; cohortId?: string | null }
): Promise<{ invited: number; skipped: number }> {
  const { org, membership } = await requireInstitution(user, orgId);
  if (!isLecturer(org, user, membership)) throw new AppError("Only lecturers can invite members.", { status: 403 });
  const db = getStore();
  const emails = Array.from(new Set(input.emails.map((value) => value.trim().toLowerCase()).filter(Boolean))).slice(0, 500);
  if (emails.length === 0) throw new AppError("Add at least one email address.", { status: 422 });
  const orgMembers = await db.collection<OrganizationMember>("org_members").find({ where: { orgId } });
  const users = await db.collection<User>("users").find();
  const userByEmail = new Map(users.map((row) => [row.email.toLowerCase(), row]));
  const memberUserIds = new Set(orgMembers.map((row) => row.userId));
  const existingInvites = await db.collection<InstitutionInvite>("institution_invites").find({ where: { orgId, status: "pending" } });
  const invitedEmails = new Set(existingInvites.map((row) => row.email));
  const activeKind =
    input.kind === "student"
      ? orgMembers.filter((row) => row.status === "active" && normalizeKind(row) === "student").length + existingInvites.filter((row) => row.kind === "student").length
      : orgMembers.filter((row) => row.status === "active" && normalizeKind(row) === "lecturer").length + existingInvites.filter((row) => row.kind === "lecturer").length;
  const limit = input.kind === "student" ? org.studentLimit ?? INSTITUTION_PRICING.includedStudents : org.lecturerLimit ?? INSTITUTION_PRICING.includedLecturers;

  const now = nowIso();
  const expiresAt = new Date(Date.now() + 14 * 86_400_000).toISOString();
  let invited = 0;
  let skipped = 0;
  for (const email of emails) {
    if (invitedEmails.has(email) || (!input.cohortId && userByEmail.get(email) && memberUserIds.has(userByEmail.get(email)!.id))) {
      skipped++;
      continue;
    }
    if (activeKind + invited >= limit) {
      throw new AppError(`The ${input.kind} limit of ${limit} is reached. Raise the limit before inviting more.`, { status: 422 });
    }
    const token = randomBytes(24).toString("hex");
    const invite: InstitutionInvite = {
      id: crypto.randomUUID(),
      orgId,
      email,
      name: null,
      kind: input.kind,
      cohortId: input.cohortId ?? null,
      tokenHash: hashToken(token),
      tokenPreview: token.slice(0, 8),
      status: "pending",
      invitedBy: user.id,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    };
    await db.collection<InstitutionInvite>("institution_invites").insert(invite);
    const link = appUrl(`/institution/invite/${token}`);
    await sendMail({
      to: email,
      subject: `${user.name} invited you to ${org.name} on PaceUp`,
      kind: "invitation",
      html: layout(
        `Join ${org.name} on PaceUp`,
        `<p>${user.name} invited you to ${org.name} as a ${input.kind}.</p>
         <p>Open the link, sign in with this email address, and your account will be linked to the institution.</p>
         ${button(link, "Accept invitation")}
         <p style="color:#64748b">This invitation expires in 14 days and can only be used once.</p>`
      ),
      text: `Join ${org.name} on PaceUp: ${link}`,
      meta: { orgId, inviteId: invite.id },
    });
    invited++;
  }
  await logAudit({ actor: user, action: "institution.invited", targetType: "organization", targetId: orgId, meta: { invited, skipped, kind: input.kind } });
  return { invited, skipped };
}

export async function revokeInstitutionInvite(user: User, orgId: string, inviteId: string): Promise<void> {
  const { org, membership } = await requireInstitution(user, orgId);
  if (!isLecturer(org, user, membership)) throw new AppError("Only lecturers can revoke invitations.", { status: 403 });
  const db = getStore();
  const invite = await db.collection<InstitutionInvite>("institution_invites").get(inviteId);
  if (!invite || invite.orgId !== orgId) throw new AppError("Invitation not found.", { status: 404 });
  await db.collection<InstitutionInvite>("institution_invites").update(inviteId, { status: "revoked", updatedAt: nowIso() });
}

export interface InvitePreview {
  org: Organization;
  kind: "student" | "lecturer";
  email: string;
  cohortName: string | null;
  expired: boolean;
  accepted: boolean;
}

export async function previewInstitutionInvite(token: string): Promise<InvitePreview | null> {
  const rows = await getStore()
    .collection<InstitutionInvite>("institution_invites")
    .find({ where: { tokenHash: hashToken(token) }, limit: 1 });
  const invite = rows[0];
  if (!invite) return null;
  const db = getStore();
  const org = await db.collection<Organization>("organizations").get(invite.orgId);
  if (!org) return null;
  const cohort = invite.cohortId ? await db.collection<InstitutionCohort>("institution_cohorts").get(invite.cohortId) : null;
  return {
    org,
    kind: invite.kind,
    email: invite.email,
    cohortName: cohort?.name ?? null,
    expired: new Date(invite.expiresAt).getTime() <= Date.now() || invite.status === "expired" || invite.status === "revoked",
    accepted: invite.status === "accepted",
  };
}

export async function acceptInstitutionInvite(user: User, token: string): Promise<Organization> {
  const rows = await getStore()
    .collection<InstitutionInvite>("institution_invites")
    .find({ where: { tokenHash: hashToken(token) }, limit: 1 });
  const invite = rows[0];
  if (!invite || invite.status !== "pending") throw new AppError("This invitation is not valid or was already used.", { status: 404 });
  if (new Date(invite.expiresAt).getTime() <= Date.now()) {
    await getStore().collection<InstitutionInvite>("institution_invites").update(invite.id, { status: "expired", updatedAt: nowIso() });
    throw new AppError("This invitation has expired. Ask the lecturer to send a new one.", { status: 410 });
  }
  if (user.email.toLowerCase() !== invite.email.toLowerCase()) {
    throw new AppError(`This invitation was sent to ${invite.email}. Sign in with that address to accept it.`, { status: 403 });
  }
  const db = getStore();
  const org = await db.collection<Organization>("organizations").get(invite.orgId);
  if (!org || org.plan !== "institution") throw new AppError("This institution no longer exists.", { status: 404 });
  if (user.orgId && user.orgId !== org.id) {
    throw new AppError("Your account already belongs to another organization. Leave it before joining an institution.", { status: 409 });
  }

  const orgMembers = await db.collection<OrganizationMember>("org_members").find({ where: { orgId: org.id } });
  const kindCount = orgMembers.filter((row) => row.status === "active" && normalizeKind(row) === invite.kind).length;
  const limit = invite.kind === "student" ? org.studentLimit ?? INSTITUTION_PRICING.includedStudents : org.lecturerLimit ?? INSTITUTION_PRICING.includedLecturers;
  const existing = orgMembers.find((row) => row.userId === user.id);
  if (!existing && kindCount >= limit) throw new AppError("This institution has no seats left for your role.", { status: 409 });

  const now = nowIso();
  const role: OrganizationMember["role"] = invite.kind === "lecturer" ? "supervisor" : "member";
  if (existing) {
    await db.collection<OrganizationMember>("org_members").update(existing.id, {
      status: "active",
      kind: invite.kind,
      role,
      cohortId: invite.cohortId ?? existing.cohortId ?? null,
      joinedAt: now,
      updatedAt: now,
    });
  } else {
    await db.collection<OrganizationMember>("org_members").insert({
      id: crypto.randomUUID(),
      orgId: org.id,
      userId: user.id,
      role,
      title: invite.kind === "lecturer" ? "Lecturer" : "Student",
      status: "active",
      kind: invite.kind,
      cohortId: invite.cohortId ?? null,
      groupId: null,
      invitedBy: invite.invitedBy,
      joinedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  }
  const memberIds = Array.from(new Set([...(org.memberIds ?? []), user.id]));
  await db.collection<Organization>("organizations").update(org.id, {
    memberIds,
    usedSeats: Math.min(org.seatLimit ?? memberIds.length, memberIds.length),
    updatedAt: now,
  });
  await db.collection<User>("users").update(user.id, {
    orgId: org.id,
    orgRole: invite.kind === "lecturer" ? "supervisor" : "member",
    updatedAt: now,
  });
  await db.collection<InstitutionInvite>("institution_invites").update(invite.id, {
    status: "accepted",
    acceptedBy: user.id,
    acceptedAt: now,
    updatedAt: now,
  });
  await notify({
    userId: invite.invitedBy,
    type: "institution",
    title: "Institution invitation accepted",
    body: `${user.name} joined ${org.name} as a ${invite.kind}.`,
    href: "/app/institution",
    actorId: user.id,
    dedupeKey: `invite-accepted:${invite.id}`,
  });
  await logAudit({ actor: user, action: "institution.invite_accepted", targetType: "organization", targetId: org.id, meta: { inviteId: invite.id } });
  return org;
}

/* -------------------------- Membership management ------------------------- */

export async function approveInstitutionMember(user: User, orgId: string, memberId: string): Promise<void> {
  const { org, membership } = await requireInstitution(user, orgId);
  if (!isLecturer(org, user, membership)) throw new AppError("Only lecturers can approve members.", { status: 403 });
  const db = getStore();
  const member = await db.collection<OrganizationMember>("org_members").get(memberId);
  if (!member || member.orgId !== orgId) throw new AppError("Member not found.", { status: 404 });
  if (member.status !== "invited") throw new AppError("This member is not waiting for approval.", { status: 409 });
  await db.collection<OrganizationMember>("org_members").update(memberId, {
    status: "active",
    approvedBy: user.id,
    approvedAt: nowIso(),
    updatedAt: nowIso(),
  });
  await notify({
    userId: member.userId,
    type: "institution",
    title: `You joined ${org.name}`,
    body: `${user.name} approved your request.`,
    href: "/app/institution",
    actorId: user.id,
  });
  await logAudit({ actor: user, action: "institution.member_approved", targetType: "organization", targetId: orgId, meta: { memberId } });
}

export async function declineInstitutionMember(user: User, orgId: string, memberId: string): Promise<void> {
  const { org, membership } = await requireInstitution(user, orgId);
  if (!isManager(org, user, membership)) throw new AppError("Only an owner or admin can decline requests.", { status: 403 });
  const db = getStore();
  const member = await db.collection<OrganizationMember>("org_members").get(memberId);
  if (!member || member.orgId !== orgId) throw new AppError("Member not found.", { status: 404 });
  if (member.status !== "invited") throw new AppError("This member is not waiting for approval.", { status: 409 });
  await db.collection<OrganizationMember>("org_members").update(memberId, {
    status: "removed",
    updatedAt: nowIso(),
  });
  await notify({
    userId: member.userId,
    type: "institution",
    title: "Institution request declined",
    body: `Your request to join ${org.name} was not approved.`,
    href: "/app",
    actorId: user.id,
  });
}

export async function setInstitutionMemberKind(
  user: User,
  orgId: string,
  memberId: string,
  input: { kind: InstitutionMemberKind; cohortId?: string | null }
): Promise<void> {
  const { org, membership } = await requireInstitution(user, orgId);
  if (!isManager(org, user, membership)) throw new AppError("Only an owner or admin can change member types.", { status: 403 });
  const db = getStore();
  const member = await db.collection<OrganizationMember>("org_members").get(memberId);
  if (!member || member.orgId !== orgId) throw new AppError("Member not found.", { status: 404 });
  if (member.userId === org.ownerId) throw new AppError("The owner's type cannot be changed.", { status: 409 });
  const role: OrganizationMember["role"] = input.kind === "lecturer" ? "supervisor" : "member";
  await db.collection<OrganizationMember>("org_members").update(memberId, {
    kind: input.kind,
    role,
    cohortId: input.cohortId ?? null,
    groupId: null,
    updatedAt: nowIso(),
  });
  const target = await db.collection<User>("users").get(member.userId);
  if (target) {
    await db.collection<User>("users").update(target.id, { orgRole: role, updatedAt: nowIso() });
  }
  await logAudit({ actor: user, action: "institution.member_type", targetType: "organization", targetId: orgId, meta: { memberId, kind: input.kind } });
}

/**
 * Badges are grants, not automatic assessments. Only lecturers or institution
 * managers can award them, and the award is stored on the member record with
 * the granting user attached.
 */
export async function awardBadge(
  user: User,
  orgId: string,
  memberId: string,
  input: { label: string; note?: string }
): Promise<void> {
  const { org, membership } = await requireInstitution(user, orgId);
  if (!isLecturer(org, user, membership)) throw new AppError("Only lecturers can award badges.", { status: 403 });
  const db = getStore();
  const member = await db.collection<OrganizationMember>("org_members").get(memberId);
  if (!member || member.orgId !== orgId) throw new AppError("Member not found.", { status: 404 });
  if (member.userId === user.id) throw new AppError("You cannot award a badge to yourself.", { status: 409 });
  const label = input.label.trim().slice(0, 40);
  if (!label) throw new AppError("Give the badge a short name.", { status: 422 });
  const badges = [
    ...(member.badges ?? []),
    { label, note: input.note?.trim().slice(0, 200) || null, awardedBy: user.id, awardedAt: nowIso() },
  ].slice(-30);
  await db.collection<OrganizationMember>("org_members").update(memberId, { badges, updatedAt: nowIso() });
  await notify({
    userId: member.userId,
    type: "institution",
    title: `Badge awarded: ${label}`,
    body: `${user.name} awarded you “${label}”${input.note ? ` — ${input.note}` : ""} in ${org.name}.`,
    href: "/app/institution",
    actorId: user.id,
    dedupeKey: `badge:${memberId}:${label}:${new Date().toISOString().slice(0, 10)}`,
  });
  await logAudit({ actor: user, action: "institution.badge_awarded", targetType: "organization", targetId: orgId, meta: { memberId, label } });
}

/* --------------------------- Cohort → project ----------------------------- */

export async function assignCohortToProject(
  user: User,
  orgId: string,
  input: { projectId: string; cohortId: string }
): Promise<{ added: number }> {
  const { org, membership } = await requireInstitution(user, orgId);
  if (!isLecturer(org, user, membership)) throw new AppError("Only lecturers can assign a cohort.", { status: 403 });
  const db = getStore();
  const project = await db.collection<Project>("projects").get(input.projectId);
  if (!project) throw new AppError("Project not found.", { status: 404 });
  const projectMembers = await db.collection<ProjectMember>("project_members").find({ where: { projectId: project.id } });
  const me = projectMembers.find((row) => row.userId === user.id && row.status === "active");
  if (!me || !["owner", "manager", "lead"].includes(me.role)) {
    throw new AppError("You need manager or lead rights on that project to assign a cohort.", { status: 403 });
  }
  const cohort = await db.collection<InstitutionCohort>("institution_cohorts").get(input.cohortId);
  if (!cohort || cohort.orgId !== orgId) throw new AppError("Cohort not found.", { status: 404 });
  const students = (
    await db.collection<OrganizationMember>("org_members").find({ where: { orgId, cohortId: cohort.id, status: "active" } })
  ).filter((row) => normalizeKind(row) === "student");
  const existingUserIds = new Set(projectMembers.map((row) => row.userId));
  const now = nowIso();
  const addedUserIds: string[] = [];
  for (const student of students) {
    if (existingUserIds.has(student.userId)) continue;
    await db.collection<ProjectMember>("project_members").insert({
      id: crypto.randomUUID(),
      projectId: project.id,
      userId: student.userId,
      role: "contributor",
      teamId: null,
      status: "active",
      invitedBy: user.id,
      joinedAt: now,
      lastReadAt: null,
      createdAt: now,
      updatedAt: now,
    });
    addedUserIds.push(student.userId);
  }
  if (addedUserIds.length) {
    await db.collection<Project>("projects").update(project.id, {
      memberCount: project.memberCount + addedUserIds.length,
      updatedAt: now,
    });
    await notifyMany(addedUserIds, {
      type: "team",
      title: `Added to ${project.title}`,
      body: `${user.name} added your cohort to this project as contributors.`,
      projectId: project.id,
      actorId: user.id,
      href: `/app/projects/${project.id}`,
      dedupeKey: `cohort-assign:${cohort.id}:${project.id}`,
    });
    await logActivity({
      projectId: project.id,
      actor: user,
      type: "members.cohort_assigned",
      targetType: "project",
      targetId: project.id,
      summary: `${user.name} assigned ${addedUserIds.length} student${addedUserIds.length === 1 ? "" : "s"} from ${cohort.name}`,
    });
  }
  await logAudit({ actor: user, action: "institution.cohort_assigned", targetType: "project", targetId: project.id, meta: { cohortId: cohort.id, added: addedUserIds.length } });
  return { added: addedUserIds.length };
}

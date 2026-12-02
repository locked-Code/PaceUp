import { createHash } from "node:crypto";
import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { notify } from "@/lib/notify";
import { emitToProject, emitToUser } from "@/lib/realtime";
import { nowIso } from "@/lib/utils";
import type { JoinCode, Project, ProjectMember, ProjectRole, Team, TeamMember, User } from "@/lib/types";
import { logAudit, requireProjectAccess } from "@/server/access";
import { logActivity } from "./projects";
import { ensureGeneralTeam } from "./teams";

export interface JoinPreview {
  projectId: string;
  title: string;
  logoDataUrl: string | null;
  accentColor: string;
  description: string;
  scope: string | null;
  objectives: string[];
  ownerName: string;
  memberCount: number;
  startDate: string;
  endDate: string;
  joinEnabled: boolean;
  joinable: boolean;
  alreadyMember: boolean;
  reason?: string;
}

function newToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function findByToken(token: string): Promise<Project | null> {
  if (!/^[0-9a-f]{32,64}$/i.test(token)) return null;
  const rows = await getStore().collection<Project>("projects").find({ where: { joinToken: token }, limit: 1 });
  return rows[0] ?? null;
}

export async function getJoinPreview(token: string, user: User | null): Promise<JoinPreview | null> {
  const project = await findByToken(token);
  if (!project) return null;
  const db = getStore();
  const owner = await db.collection<User>("users").get(project.ownerId);
  const membership = user
    ? (await db.collection<ProjectMember>("project_members").find({ where: { projectId: project.id, userId: user.id }, limit: 1 }))[0]
    : null;
  const active = await db.collection<ProjectMember>("project_members").find({ where: { projectId: project.id, status: "active" } });
  const alreadyMember = Boolean(membership && membership.status === "active");
  const joinable =
    project.joinEnabled !== false &&
    project.status === "active" &&
    !alreadyMember &&
    membership?.status !== "removed";
  const reason = alreadyMember
    ? "You are already a member."
    : membership?.status === "removed"
      ? "Your membership was removed. Ask the owner for a new invitation."
      : project.joinEnabled === false
        ? "The owner has paused joining for this project."
        : project.status !== "active"
          ? "This project is not open for joining yet."
          : undefined;

  return {
    projectId: project.id,
    title: project.title,
    logoDataUrl: project.logoDataUrl ?? null,
    accentColor: project.accentColor,
    description: project.description,
    scope: project.scope ?? null,
    objectives: project.objectives ?? [],
    ownerName: owner?.name ?? "the project owner",
    memberCount: active.length,
    startDate: project.startDate,
    endDate: project.endDate,
    joinEnabled: project.joinEnabled !== false,
    joinable,
    alreadyMember,
    reason,
  };
}

export async function joinProjectByToken(user: User, token: string): Promise<Project> {
  const project = await findByToken(token);
  if (!project) throw new AppError("This join code is not valid. Ask the owner for a fresh QR code.", { status: 404 });
  return joinProjectCore(user, project, "qr");
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_TTL_MS = 7 * 86_400_000;

function newJoinCode(length = 8): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

function hashJoinCode(code: string): string {
  return createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
}

async function findActiveProjectCode(code: string): Promise<{ project: Project; record: JoinCode } | null> {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(normalized)) return null;
  const rows = await getStore()
    .collection<JoinCode>("join_codes")
    .find({ where: { codeHash: hashJoinCode(normalized), scope: "project", active: true }, limit: 1 });
  const record = rows[0];
  if (!record) return null;
  if (new Date(record.expiresAt).getTime() <= Date.now()) return null;
  if (record.maxUses > 0 && record.uses >= record.maxUses) return null;
  const project = await getStore().collection<Project>("projects").get(record.targetId);
  if (!project) return null;
  return { project, record };
}

export async function previewProjectJoinByCode(code: string, user: User | null): Promise<JoinPreview | null> {
  const found = await findActiveProjectCode(code);
  if (!found) return null;
  return getJoinPreview(found.project.joinToken ?? "", user);
}

export async function joinProjectByCode(user: User, code: string): Promise<Project> {
  const found = await findActiveProjectCode(code);
  if (!found) {
    throw new AppError("That code is not valid, has expired, or belongs to another workspace.", { status: 404 });
  }
  const project = await joinProjectCore(user, found.project, "code");
  await getStore().collection<JoinCode>("join_codes").update(found.record.id, {
    uses: found.record.uses + 1,
    usedAt: nowIso(),
    usedBy: user.id,
    active: found.record.maxUses > 0 && found.record.uses + 1 >= found.record.maxUses ? false : found.record.active,
    updatedAt: nowIso(),
  });
  return project;
}

export interface ProjectJoinCode {
  code: string;
  expiresAt: string;
  maxUses: number;
}

export async function rotateProjectJoinCode(user: User, projectId: string): Promise<ProjectJoinCode> {
  await requireProjectAccess(projectId, user, "project.edit");
  const db = getStore();
  const existing = await db
    .collection<JoinCode>("join_codes")
    .find({ where: { targetId: projectId, scope: "project", active: true } });
  for (const row of existing) await db.collection<JoinCode>("join_codes").update(row.id, { active: false, updatedAt: nowIso() });

  const now = nowIso();
  const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();
  const code = newJoinCode(8);
  await db.collection<JoinCode>("join_codes").insert({
    id: crypto.randomUUID(),
    scope: "project",
    targetId: projectId,
    codeHash: hashJoinCode(code),
    codePreview: code.slice(-4),
    createdBy: user.id,
    expiresAt,
    usedAt: null,
    usedBy: null,
    maxUses: 0,
    uses: 0,
    active: true,
    createdAt: now,
    updatedAt: now,
  });
  await logAudit({
    actor: user,
    action: "project.join_code_rotated",
    targetType: "project",
    targetId: projectId,
  });
  return { code, expiresAt, maxUses: 0 };
}

export async function getActiveProjectJoinCode(projectId: string): Promise<{ preview: string; expiresAt: string } | null> {
  const rows = await getStore()
    .collection<JoinCode>("join_codes")
    .find({ where: { targetId: projectId, scope: "project", active: true }, orderBy: { field: "createdAt", direction: "desc" }, limit: 1 });
  const record = rows[0];
  if (!record || new Date(record.expiresAt).getTime() <= Date.now()) return null;
  return { preview: record.codePreview, expiresAt: record.expiresAt };
}

async function joinProjectCore(user: User, project: Project, via: "qr" | "code"): Promise<Project> {
  if (project.joinEnabled === false) throw new AppError("The owner has paused joining for this project.", { status: 403 });
  if (project.status !== "active") throw new AppError("This project is not open for joining yet.", { status: 409 });
  const db = getStore();
  const existing = (
    await db.collection<ProjectMember>("project_members").find({ where: { projectId: project.id, userId: user.id }, limit: 1 })
  )[0];
  if (existing?.status === "active") return project;
  if (existing?.status === "removed") {
    throw new AppError("Your membership was removed. Ask the owner for a new invitation.", { status: 403 });
  }

  const now = nowIso();
  const role: ProjectRole = project.joinRole ?? "viewer";
  if (existing) {
    await db.collection<ProjectMember>("project_members").update(existing.id, {
      status: "active",
      role,
      joinedAt: now,
      updatedAt: now,
    });
  } else {
    await db.collection<ProjectMember>("project_members").insert({
      id: crypto.randomUUID(),
      projectId: project.id,
      userId: user.id,
      role,
      status: "active",
      invitedBy: null,
      joinedAt: now,
      reason: null,
      appealStatus: "none",
      createdAt: now,
      updatedAt: now,
    });
  }

  await db.collection<Project>("projects").update(project.id, {
    memberCount: (await db.collection<ProjectMember>("project_members").find({ where: { projectId: project.id, status: "active" } })).length,
    updatedAt: now,
  });

  const general = await ensureGeneralTeam(project);
  const generalLinks = await db.collection<TeamMember>("team_members").find({ where: { teamId: general.id } });
  if (generalLinks.length < general.maxMembers && !generalLinks.some((l) => l.userId === user.id)) {
    await db.collection<TeamMember>("team_members").insert({
      id: crypto.randomUUID(),
      projectId: project.id,
      teamId: general.id,
      userId: user.id,
      isLead: false,
      createdAt: now,
      updatedAt: now,
    });
  }

  const how = via === "qr" ? "by QR code" : "with a join code";
  await notify({
    userId: project.ownerId,
    type: "team",
    title: via === "qr" ? "Someone joined by QR code" : "Someone joined with a code",
    body: `${user.name} joined “${project.title}” ${how} as ${role}.`,
    projectId: project.id,
    actorId: user.id,
    href: `/app/projects/${project.id}?tab=members`,
    dedupeKey: `${via === "qr" ? "qr-join" : "code-join"}:${project.id}:${user.id}`,
  });
  await logActivity({
    projectId: project.id,
    actor: user,
    type: "member.joined",
    summary: `${user.name} joined the project ${how} as ${role}.`,
    targetType: "member",
    targetId: user.id,
  });
  await logAudit({
    actor: user,
    action: via === "qr" ? "member.qr_join" : "member.code_join",
    targetType: "project",
    targetId: project.id,
    meta: { role },
  });
  emitToProject(project.id, "members", { userId: user.id, role });
  emitToUser(project.ownerId, "projects", project);
  return project;
}

export async function updateJoinSettings(
  user: User,
  projectId: string,
  input: { joinEnabled: boolean; joinRole: ProjectRole }
): Promise<Project> {
  await requireProjectAccess(projectId, user, "project.edit");
  const db = getStore();
  const project = await db.collection<Project>("projects").get(projectId);
  if (!project) throw new AppError("Project not found.", { status: 404 });
  const updated = (await db.collection<Project>("projects").update(projectId, {
    joinEnabled: input.joinEnabled,
    joinRole: input.joinRole,
    updatedAt: nowIso(),
  }))!;
  await logAudit({
    actor: user,
    action: "project.join_settings",
    targetType: "project",
    targetId: projectId,
    meta: { joinEnabled: input.joinEnabled, joinRole: input.joinRole },
  });
  emitToProject(projectId, "project", updated);
  return updated;
}

export async function rotateJoinToken(user: User, projectId: string): Promise<Project> {
  await requireProjectAccess(projectId, user, "project.edit");
  const db = getStore();
  const project = await db.collection<Project>("projects").get(projectId);
  if (!project) throw new AppError("Project not found.", { status: 404 });
  const updated = (await db.collection<Project>("projects").update(projectId, {
    joinToken: newToken(),
    updatedAt: nowIso(),
  }))!;
  await logAudit({
    actor: user,
    action: "project.join_token_rotate",
    targetType: "project",
    targetId: projectId,
  });
  emitToProject(projectId, "project", updated);
  return updated;
}

export async function ensureJoinToken(project: Project): Promise<Project> {
  if (project.joinToken) return project;
  return (await getStore().collection<Project>("projects").update(project.id, { joinToken: newToken() }))!;
}

export type { Team };
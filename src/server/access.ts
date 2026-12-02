import { cookies } from "next/headers";
import { getStore } from "@/lib/db";
import { PASSCODE_TICKET_COOKIE } from "@/lib/constants";
import { verifyPasscodeTicket } from "@/lib/auth/jwt";
import type { AuditLog, Project, ProjectMember, User } from "@/lib/types";
import { AppError } from "@/lib/errors";
import { canMember, type Capability } from "@/lib/permissions";
import { nowIso } from "@/lib/utils";

export async function logAudit(input: {
  actor?: Pick<User, "id" | "email"> | null;
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  meta?: Record<string, unknown>;
  ip?: string | null;
}): Promise<void> {
  const now = nowIso();
  await getStore()
    .collection<AuditLog>("audit_logs")
    .insert({
      id: crypto.randomUUID(),
      actorId: input.actor?.id ?? input.actorId ?? null,
      actorEmail: input.actor?.email ?? input.actorEmail ?? null,
      action: input.action,
      targetType: input.targetType ?? null,
      targetId: input.targetId ?? null,
      meta: input.meta ?? {},
      ip: input.ip ?? null,
      createdAt: now,
      updatedAt: now,
    });
}

export interface ProjectAccess {
  project: Project;
  membership: ProjectMember;
}

export async function getMembership(projectId: string, userId: string): Promise<ProjectMember | null> {
  const rows = await getStore()
    .collection<ProjectMember>("project_members")
    .find({ where: { projectId, userId }, limit: 1 });
  return rows[0] ?? null;
}

export async function getProject(projectId: string): Promise<Project | null> {
  return getStore().collection<Project>("projects").get(projectId);
}

export async function requireProjectAccess(
  projectId: string,
  user: User,
  capability?: Capability
): Promise<ProjectAccess> {
  const project = await getProject(projectId);
  if (!project) throw new AppError("Project not found.", { status: 404, code: "project_not_found" });
  const membership = await getMembership(projectId, user.id);
  if (!membership || membership.status !== "active") {
    throw new AppError("You do not have access to this project.", { status: 403, code: "forbidden" });
  }
  if (capability && !canMember(membership, capability)) {
    throw new AppError("Your project role does not allow this action.", { status: 403, code: "insufficient_role" });
  }
  if (project.status === "archived" && capability && capability !== "project.view") {
    throw new AppError("This project is archived. Restore it before making changes.", {
      status: 409,
      code: "archived",
    });
  }
  return { project, membership };
}

export async function requireProjectMember(projectId: string, user: User): Promise<ProjectAccess> {
  return requireProjectAccess(projectId, user, "project.view");
}

export async function hasProjectPasscodeTicket(projectId: string, userId: string): Promise<boolean> {
  const store = await cookies();
  const token = store.get(`${PASSCODE_TICKET_COOKIE}_${projectId}`)?.value;
  const ticket = await verifyPasscodeTicket(token);
  return Boolean(ticket && ticket.sub === userId && ticket.projectId === projectId);
}

export async function listActiveMemberships(userId: string): Promise<ProjectMember[]> {
  return getStore()
    .collection<ProjectMember>("project_members")
    .find({ where: { userId, status: "active" } });
}

export async function listProjectMembers(projectId: string): Promise<ProjectMember[]> {
  return getStore().collection<ProjectMember>("project_members").find({
    where: { projectId },
    orderBy: { field: "joinedAt", direction: "asc" },
  });
}

export async function activeProjectMemberIds(projectId: string): Promise<string[]> {
  const members = await getStore()
    .collection<ProjectMember>("project_members")
    .find({ where: { projectId, status: "active" } });
  return members.map((m) => m.userId);
}

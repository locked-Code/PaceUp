import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { assignableRoles, can } from "@/lib/permissions";
import { emitToProject, emitToUser } from "@/lib/realtime";
import { notify } from "@/lib/notify";
import { removalReasonLabels, removalSummary } from "@/lib/removal";
import { nowIso } from "@/lib/utils";
import type { Invitation, Project, ProjectMember, ProjectRole, User } from "@/lib/types";
import { logAudit, requireProjectAccess } from "@/server/access";
import { assertMemberLimit, getEntitlements } from "@/server/entitlements";
import { recordMembershipEvent } from "./membership-events";
import { logActivity } from "./projects";

const INVITE_TTL_MS = 14 * 24 * 60 * 60 * 1000;

async function activeMembers(projectId: string): Promise<ProjectMember[]> {
  return getStore()
    .collection<ProjectMember>("project_members")
    .find({ where: { projectId, status: "active" } });
}

async function ownerUser(project: Project): Promise<User> {
  const owner = await getStore().collection<User>("users").get(project.ownerId);
  if (!owner) throw new AppError("Project owner account not found.", { status: 409 });
  return owner;
}

async function syncMemberCount(projectId: string): Promise<void> {
  const members = await activeMembers(projectId);
  await getStore().collection<Project>("projects").update(projectId, {
    memberCount: members.length,
    updatedAt: nowIso(),
  });
}

export async function findRegisteredUserByEmail(email: string): Promise<User | null> {
  const rows = await getStore()
    .collection<User>("users")
    .find({ where: { emailNormalized: email.trim().toLowerCase() }, limit: 1 });
  const user = rows[0];
  return user && !user.deletedAt && user.status === "active" ? user : null;
}

export async function inviteMember(
  user: User,
  projectId: string,
  input: { email: string; role: ProjectRole; message?: string }
): Promise<Invitation> {
  const { project, membership } = await requireProjectAccess(projectId, user, "members.invite");
  const allowedRoles = assignableRoles(membership.role);
  if (!allowedRoles.length) throw new AppError("Your role cannot invite members.", { status: 403 });
  if (!allowedRoles.includes(input.role)) {
    throw new AppError(`You can invite as: ${allowedRoles.join(", ")}.`, { status: 403 });
  }

  const owner = await ownerUser(project);
  const ctx = await getEntitlements(owner);
  const active = await activeMembers(projectId);
  assertMemberLimit(ctx, active.length);

  const target = await findRegisteredUserByEmail(input.email);
  if (!target) {
    throw new AppError(
      "No registered PaceUp account uses that email. Invitations only work for registered users — ask them to sign up first.",
      { status: 404, code: "user_not_found" }
    );
  }

  const db = getStore();
  const currentMembership = (
    await db.collection<ProjectMember>("project_members").find({ where: { projectId, userId: target.id }, limit: 1 })
  )[0];
  if (currentMembership && currentMembership.status !== "removed") {
    throw new AppError("This person is already part of the project.", { status: 409, code: "already_member" });
  }
  const pending = await db
    .collection<Invitation>("invitations")
    .find({ where: { projectId, invitedUserId: target.id, status: "pending" }, limit: 1 });
  if (pending.length) throw new AppError("An invitation is already pending for this person.", { status: 409 });

  const now = nowIso();
  const invitation: Invitation = {
    id: crypto.randomUUID(),
    projectId,
    email: target.email,
    invitedUserId: target.id,
    invitedBy: user.id,
    role: input.role,
    status: "pending",
    message: input.message ?? null,
    expiresAt: new Date(Date.now() + INVITE_TTL_MS).toISOString(),
    respondedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<Invitation>("invitations").insert(invitation);
  await notify({
    userId: target.id,
    type: "invitation",
    title: `Invitation to ${project.title}`,
    body: `${user.name} invited you as ${input.role}.`,
    projectId,
    actorId: user.id,
    href: "/app/invitations",
    dedupeKey: `invite:${invitation.id}`,
  });
  await logActivity({
    projectId,
    actor: user,
    type: "member.invited",
    summary: `${user.name} invited ${target.name} as ${input.role}.`,
    targetType: "invitation",
    targetId: invitation.id,
  });
  await logAudit({
    actor: user,
    action: "member.invite",
    targetType: "invitation",
    targetId: invitation.id,
    meta: { projectId, role: input.role, invitedUserId: target.id },
  });
  emitToProject(projectId, "invitation", invitation);
  emitToUser(target.id, "invitation", invitation);
  return invitation;
}

export async function searchInvitee(
  user: User,
  projectId: string,
  email: string
): Promise<{ id: string; name: string; email: string }> {
  await requireProjectAccess(projectId, user, "members.invite");
  const target = await findRegisteredUserByEmail(email);
  if (!target) {
    throw new AppError(
      "No registered PaceUp account uses that email. Invitations only work for registered users.",
      { status: 404, code: "user_not_found" }
    );
  }
  return { id: target.id, name: target.name, email: target.email };
}

export async function listMyInvitations(user: User): Promise<(Invitation & { projectTitle: string; inviterName: string })[]> {
  const db = getStore();
  const invitations = await db
    .collection<Invitation>("invitations")
    .find({
      where: { invitedUserId: user.id, status: "pending" },
      orderBy: { field: "createdAt", direction: "desc" },
      limit: 50,
    });
  const now = Date.now();
  const projects = await db.collection<Project>("projects").find();
  const users = await db.collection<User>("users").find();
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const userById = new Map(users.map((u) => [u.id, u]));
  return invitations
    .filter((inv) => new Date(inv.expiresAt).getTime() > now)
    .map((inv) => ({
      ...inv,
      projectTitle: projectById.get(inv.projectId)?.title ?? "Project",
      inviterName: userById.get(inv.invitedBy)?.name ?? "A member",
    }));
}

export async function respondInvitation(user: User, invitationId: string, accept: boolean): Promise<Invitation> {
  const db = getStore();
  const invitation = await db.collection<Invitation>("invitations").get(invitationId);
  if (!invitation || invitation.invitedUserId !== user.id) throw new AppError("Invitation not found.", { status: 404 });
  if (invitation.status !== "pending") throw new AppError("This invitation has already been answered.", { status: 409 });
  if (new Date(invitation.expiresAt).getTime() < Date.now()) {
    await db.collection<Invitation>("invitations").update(invitation.id, { status: "expired", updatedAt: nowIso() });
    throw new AppError("This invitation has expired. Ask a project manager to send a new one.", { status: 410 });
  }
  const project = await db.collection<Project>("projects").get(invitation.projectId);
  if (!project) throw new AppError("The project no longer exists.", { status: 404 });

  const now = nowIso();
  if (accept) {
    const existing = (
      await db.collection<ProjectMember>("project_members").find({
        where: { projectId: project.id, userId: user.id },
        limit: 1,
      })
    )[0];
    if (existing) {
      await db.collection<ProjectMember>("project_members").update(existing.id, {
        role: invitation.role,
        status: "active",
        reason: null,
        removedAt: null,
        suspendedAt: null,
        appealStatus: "none",
        updatedAt: now,
      });
    } else {
      await db.collection<ProjectMember>("project_members").insert({
        id: crypto.randomUUID(),
        projectId: project.id,
        userId: user.id,
        role: invitation.role,
        status: "active",
        invitedBy: invitation.invitedBy,
        joinedAt: now,
        reason: null,
        appealStatus: "none",
        createdAt: now,
        updatedAt: now,
      });
    }
    await syncMemberCount(project.id);
  }

  const updated = (await db.collection<Invitation>("invitations").update(invitation.id, {
    status: accept ? "accepted" : "declined",
    respondedAt: now,
    updatedAt: now,
  }))!;

  await notify({
    userId: invitation.invitedBy,
    type: "invitation_response",
    title: accept ? "Invitation accepted" : "Invitation declined",
    body: `${user.name} ${accept ? "accepted" : "declined"} the invitation to ${project.title}.`,
    projectId: project.id,
    actorId: user.id,
    href: `/app/projects/${project.id}?tab=members`,
  });
  await logActivity({
    projectId: project.id,
    actor: user,
    type: "member.responded",
    summary: `${user.name} ${accept ? "joined the project" : "declined the invitation"}.`,
    targetType: "invitation",
    targetId: invitation.id,
  });
  emitToProject(project.id, "member", { action: accept ? "joined" : "declined", userId: user.id });
  emitToUser(user.id, "invitation", updated);
  return updated;
}

export async function revokeInvitation(user: User, projectId: string, invitationId: string): Promise<void> {
  await requireProjectAccess(projectId, user, "members.invite");
  const db = getStore();
  const invitation = await db.collection<Invitation>("invitations").get(invitationId);
  if (!invitation || invitation.projectId !== projectId) throw new AppError("Invitation not found.", { status: 404 });
  if (invitation.status !== "pending") throw new AppError("Only pending invitations can be revoked.", { status: 409 });
  await db.collection<Invitation>("invitations").update(invitationId, { status: "revoked", updatedAt: nowIso() });
  emitToProject(projectId, "invitation.updated", { id: invitationId, status: "revoked" });
}

export async function updateMember(
  user: User,
  projectId: string,
  memberId: string,
  input: {
    action: "role" | "suspend" | "remove" | "restore";
    role?: ProjectRole;
    reason?: string;
    reasons?: string[];
    note?: string;
  }
): Promise<ProjectMember> {
  const { project, membership: actorMembership } = await requireProjectAccess(projectId, user, "members.view");
  const capsOk =
    can(actorMembership.role, actorMembership.status, "members.manage") ||
    can(actorMembership.role, actorMembership.status, "roles.manage");
  if (!capsOk) throw new AppError("Your role cannot manage members.", { status: 403 });

  const db = getStore();
  const member = await db.collection<ProjectMember>("project_members").get(memberId);
  if (!member || member.projectId !== projectId) throw new AppError("Member not found.", { status: 404 });
  if (member.role === "owner") throw new AppError("The project owner's membership cannot be changed.", { status: 409 });
  if (member.userId === user.id && input.action !== "role") {
    throw new AppError("You cannot suspend or remove yourself.", { status: 409 });
  }
  if (actorMembership.role === "manager" && member.role === "manager") {
    throw new AppError("Only the owner can manage other managers.", { status: 403 });
  }

  const now = nowIso();
  const patch: Record<string, unknown> = { updatedAt: now };
  if (input.action === "role") {
    if (!can(actorMembership.role, actorMembership.status, "roles.manage")) {
      throw new AppError("Only owners and managers can change roles.", { status: 403 });
    }
    if (!input.role) throw new AppError("Choose a role.", { status: 422 });
    const allowed = assignableRoles(actorMembership.role);
    if (!allowed.includes(input.role)) throw new AppError(`You can assign: ${allowed.join(", ")}.`, { status: 403 });
    patch.role = input.role;
  } else if (input.action === "suspend") {
    if (!can(actorMembership.role, actorMembership.status, "members.manage")) {
      throw new AppError("Your role cannot suspend members.", { status: 403 });
    }
    const labels = removalReasonLabels(input.reasons ?? []);
    const note = (input.note ?? input.reason ?? "").trim();
    if (labels.length === 0) throw new AppError("Select at least one reason for the suspension.", { status: 422 });
    if (!note) throw new AppError("Add a short explanation for the member.", { status: 422 });
    patch.status = "suspended";
    patch.suspendedAt = now;
    patch.reason = removalSummary(labels, note);
    patch.removalReasons = labels;
    patch.appealStatus = "none";
    input = { ...input, reason: note, reasons: labels };
  } else if (input.action === "remove") {
    if (!can(actorMembership.role, actorMembership.status, "members.manage")) {
      throw new AppError("Your role cannot remove members.", { status: 403 });
    }
    const labels = removalReasonLabels(input.reasons ?? []);
    const note = (input.note ?? input.reason ?? "").trim();
    if (labels.length === 0) throw new AppError("Select at least one reason for removing the member.", { status: 422 });
    if (!note) throw new AppError("Add a short explanation for the member.", { status: 422 });
    patch.status = "removed";
    patch.removedAt = now;
    patch.reason = removalSummary(labels, note);
    patch.removalReasons = labels;
    patch.appealStatus = "none";
    input = { ...input, reason: note, reasons: labels };
  } else {
    if (!can(actorMembership.role, actorMembership.status, "members.manage")) {
      throw new AppError("Your role cannot restore members.", { status: 403 });
    }
    patch.status = "active";
    patch.suspendedAt = null;
    patch.removedAt = null;
    patch.reason = null;
    patch.appealStatus = "none";
  }

  const updated = (await db.collection<ProjectMember>("project_members").update(memberId, patch))!;
  await syncMemberCount(projectId);

  if (input.action === "remove" || input.action === "suspend") {
    await recordMembershipEvent(user, {
      scope: "project",
      action: input.action,
      subjectUserId: member.userId,
      scopeName: project.title,
      reasons: input.reasons ?? [],
      note: input.reason ?? "",
      projectId,
      role: member.role,
      notifySubject: false,
    });
  }

  await notify({
    userId: member.userId,
    type: "member_changed",
    title:
      input.action === "role"
        ? "Your project role changed"
        : input.action === "suspend"
          ? "Your project access is suspended"
          : input.action === "remove"
            ? "You were removed from a project"
            : "Your project access was restored",
    body:
      input.action === "role"
        ? `${user.name} changed your role to ${input.role} in ${project.title}.`
        : `${user.name} updated your access in ${project.title}${input.reason ? `: ${input.reason}` : ""}.`,
    projectId,
    actorId: user.id,
    href: input.action === "remove" || input.action === "suspend" ? null : `/app/projects/${projectId}`,
  });
  await logActivity({
    projectId,
    actor: user,
    type: `member.${input.action}`,
    summary: `${user.name} ${input.action === "role" ? `changed a member's role to ${input.role}` : `${input.action}d a member`}.`,
    targetType: "member",
    targetId: memberId,
    meta: { reason: input.reason ?? null },
  });
  await logAudit({
    actor: user,
    action: `member.${input.action}`,
    targetType: "project_member",
    targetId: memberId,
    meta: { projectId, role: input.role, reason: input.reason },
  });
  emitToProject(projectId, "member", { action: input.action, memberId });
  emitToUser(member.userId, "member", { projectId, action: input.action });
  return updated;
}

export async function submitMembershipAppeal(projectId: string, user: User, message: string): Promise<void> {
  const db = getStore();
  const member = (
    await db.collection<ProjectMember>("project_members").find({ where: { projectId, userId: user.id }, limit: 1 })
  )[0];
  if (!member || member.status === "active") throw new AppError("There is no suspended membership to appeal.", { status: 404 });
  if (member.appealStatus === "pending") throw new AppError("Your appeal is already awaiting review.", { status: 409 });
  const project = await db.collection<Project>("projects").get(projectId);
  if (!project) throw new AppError("Project not found.", { status: 404 });
  const text = message.trim();
  if (text.length < 10) throw new AppError("Explain your appeal in at least 10 characters.", { status: 422 });

  await db.collection<ProjectMember>("project_members").update(member.id, {
    appealStatus: "pending",
    appealMessage: text,
    appealAt: nowIso(),
    updatedAt: nowIso(),
  });
  const managers = await db
    .collection<ProjectMember>("project_members")
    .find({ where: { projectId, status: "active" } });
  for (const manager of managers.filter((m) => ["owner", "manager"].includes(m.role))) {
    await notify({
      userId: manager.userId,
      type: "member_changed",
      title: "Membership appeal submitted",
      body: `${user.name} appealed their access change in ${project.title}.`,
      projectId,
      actorId: user.id,
      href: `/app/projects/${projectId}?tab=members`,
      dedupeKey: `appeal:${member.id}:${Date.now()}`,
    });
  }
  await logAudit({ actor: user, action: "member.appeal", targetType: "project_member", targetId: member.id, meta: { projectId } });
}

export async function resolveMembershipAppeal(
  actor: User,
  projectId: string,
  memberId: string,
  accept: boolean
): Promise<void> {
  const { membership } = await requireProjectAccess(projectId, actor, "members.manage");
  if (!["owner", "manager"].includes(membership.role)) {
    throw new AppError("Only owners and managers can resolve appeals.", { status: 403 });
  }
  const db = getStore();
  const member = await db.collection<ProjectMember>("project_members").get(memberId);
  if (!member || member.projectId !== projectId) throw new AppError("Member not found.", { status: 404 });
  if (member.appealStatus !== "pending") throw new AppError("This member has no pending appeal.", { status: 409 });
  const now = nowIso();
  await db.collection<ProjectMember>("project_members").update(memberId, {
    appealStatus: accept ? "accepted" : "rejected",
    status: accept ? "active" : member.status,
    reason: accept ? null : member.reason,
    suspendedAt: accept ? null : member.suspendedAt,
    removedAt: accept ? null : member.removedAt,
    updatedAt: now,
  });
  await syncMemberCount(projectId);
  await notify({
    userId: member.userId,
    type: "member_changed",
    title: accept ? "Appeal accepted" : "Appeal rejected",
    body: accept
      ? `${actor.name} restored your access to the project.`
      : `${actor.name} reviewed your appeal and kept the current access decision.`,
    projectId,
    actorId: actor.id,
    href: accept ? `/app/projects/${projectId}` : null,
  });
  await logAudit({
    actor,
    action: accept ? "member.appeal_accept" : "member.appeal_reject",
    targetType: "project_member",
    targetId: memberId,
    meta: { projectId },
  });
  emitToProject(projectId, "member", { action: "appeal_resolved", memberId });
}

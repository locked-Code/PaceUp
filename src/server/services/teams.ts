import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { notify } from "@/lib/notify";
import { emitToProject } from "@/lib/realtime";
import { capabilitiesForMember, type Capability } from "@/lib/permissions";
import { removalReasonLabels } from "@/lib/removal";
import { nowIso } from "@/lib/utils";
import type { Project, ProjectMember, Team, TeamMember, User } from "@/lib/types";
import { logAudit, requireProjectAccess } from "@/server/access";
import { getEntitlements, requireFeature } from "@/server/entitlements";
import { recordMembershipEvent } from "./membership-events";
import { logActivity } from "./projects";

export interface TeamView extends Team {
  depth: number;
  leadName: string | null;
  members: {
    membershipId: string;
    userId: string;
    name: string;
    avatarUrl: string | null;
    role: string;
    jobTitle: string | null;
    isLead: boolean;
  }[];
}

export interface TeamInput {
  name: string;
  description?: string;
  parentTeamId?: string | null;
  leadId?: string | null;
  minMembers: number;
  maxMembers: number;
  color: string;
  tags: string[];
}

const MAX_DEPTH = 3;

function depthOf(team: Team, byId: Map<string, Team>): number {
  let depth = 0;
  let current: Team | undefined = team;
  const seen = new Set<string>();
  while (current?.parentTeamId && !seen.has(current.id)) {
    seen.add(current.id);
    current = byId.get(current.parentTeamId);
    depth += 1;
    if (depth > 10) break;
  }
  return depth;
}

export async function ensureGeneralTeam(project: Pick<Project, "id" | "ownerId">): Promise<Team> {
  const db = getStore();
  const existing = await db.collection<Team>("teams").find({ where: { projectId: project.id }, limit: 1 });
  if (existing.length) return existing[0];
  const now = nowIso();
  const team: Team = {
    id: crypto.randomUUID(),
    projectId: project.id,
    parentTeamId: null,
    name: "General",
    description: "Default team for members who are not assigned elsewhere.",
    leadId: project.ownerId,
    minMembers: 1,
    maxMembers: 100,
    color: "#0033FF",
    tags: [],
    order: 0,
    createdBy: project.ownerId,
    createdAt: now,
    updatedAt: now,
  };
  return db.collection<Team>("teams").insert(team);
}

export async function listTeams(projectId: string, user: User): Promise<TeamView[]> {
  const { project } = await requireProjectAccess(projectId, user, "project.view");
  if (project.orgId === undefined || project.orgId === null) {
    /* legacy project: lazily attach the owner's organization */
    const { ensurePersonalOrg } = await import("./organizations");
    const owner = (await getStore().collection<User>("users").get(project.ownerId)) ?? user;
    const org = await ensurePersonalOrg(owner);
    await getStore().collection<Project>("projects").update(project.id, { orgId: org.id });
  }
  await ensureGeneralTeam(project);
  const db = getStore();
  const [teams, links, memberships] = await Promise.all([
    db.collection<Team>("teams").find({ where: { projectId }, orderBy: { field: "order", direction: "asc" } }),
    db.collection<TeamMember>("team_members").find({ where: { projectId } }),
    db.collection<ProjectMember>("project_members").find({ where: { projectId } }),
  ]);
  const users = await db.collection<User>("users").find();
  const userById = new Map(users.map((u) => [u.id, u]));
  const membershipById = new Map(memberships.map((m) => [m.id, m]));
  const byId = new Map(teams.map((t) => [t.id, t]));

  return teams.map((team) => {
    const rowMembers = links
      .filter((l) => l.teamId === team.id)
      .map((l) => {
        const membership = membershipById.get(l.userId);
        const member = membership ? userById.get(membership.userId) : undefined;
        return membership && member
          ? {
              membershipId: membership.id,
              userId: member.id,
              name: member.name,
              avatarUrl: member.avatarUrl ?? null,
              role: membership.role,
              jobTitle: membership.jobTitle ?? null,
              isLead: l.isLead,
            }
          : null;
      })
      .filter((m): m is NonNullable<typeof m> => Boolean(m));
    return {
      ...team,
      depth: depthOf(team, byId),
      leadName: team.leadId ? (userById.get(team.leadId)?.name ?? null) : null,
      members: rowMembers,
    };
  });
}

async function depthForParent(projectId: string, parentTeamId: string | null | undefined): Promise<number> {
  if (!parentTeamId) return 0;
  const teams = await getStore().collection<Team>("teams").find({ where: { projectId } });
  const parent = teams.find((t) => t.id === parentTeamId);
  if (!parent) throw new AppError("Parent team not found.", { status: 404 });
  return depthOf(parent, new Map(teams.map((t) => [t.id, t]))) + 1;
}

export async function createTeam(user: User, projectId: string, input: TeamInput): Promise<Team> {
  const { project, membership } = await requireProjectAccess(projectId, user, "project.edit");
  const ctx = await getEntitlements(user);
  requireFeature(ctx, "subteams");
  await ensureGeneralTeam(project);
  const existing = await getStore().collection<Team>("teams").find({ where: { projectId } });
  if (existing.length >= ctx.plan.limits.teamsPerProject) {
    throw new AppError(
      `The ${ctx.plan.name} plan allows ${ctx.plan.limits.teamsPerProject} team${ctx.plan.limits.teamsPerProject === 1 ? "" : "s"} per project.`,
      { status: 403, code: "plan_limit" }
    );
  }
  const depth = await depthForParent(projectId, input.parentTeamId);
  if (depth + 1 > MAX_DEPTH) throw new AppError("Teams can be nested at most three levels deep.", { status: 422 });

  if (input.leadId) {
    const members = await getStore()
      .collection<ProjectMember>("project_members")
      .find({ where: { projectId, userId: input.leadId, status: "active" }, limit: 1 });
    if (!members.length) throw new AppError("The chosen lead is not an active member.", { status: 422 });
  }
  const now = nowIso();
  const team: Team = {
    id: crypto.randomUUID(),
    projectId,
    parentTeamId: input.parentTeamId ?? null,
    name: input.name,
    description: input.description,
    leadId: input.leadId ?? null,
    minMembers: input.minMembers,
    maxMembers: input.maxMembers,
    color: input.color,
    tags: input.tags,
    order: existing.length,
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<Team>("teams").insert(team);
  await logActivity({
    projectId,
    actor: user,
    type: "team.created",
    summary: `${user.name} created the team “${team.name}”.`,
    targetType: "team",
    targetId: team.id,
  });
  await logAudit({ actor: user, action: "team.create", targetType: "team", targetId: team.id, meta: { projectId } });
  emitToProject(projectId, "teams", team);
  void membership;
  return team;
}

export async function updateTeam(user: User, projectId: string, teamId: string, input: TeamInput): Promise<Team> {
  await requireProjectAccess(projectId, user, "project.edit");
  const db = getStore();
  const team = await db.collection<Team>("teams").get(teamId);
  if (!team || team.projectId !== projectId) throw new AppError("Team not found.", { status: 404 });
  if (input.parentTeamId === teamId) throw new AppError("A team cannot be its own parent.", { status: 422 });
  const depth = await depthForParent(projectId, input.parentTeamId);
  if (depth + 1 > MAX_DEPTH) throw new AppError("Teams can be nested at most three levels deep.", { status: 422 });
  const updated = (await db.collection<Team>("teams").update(teamId, {
    name: input.name,
    description: input.description ?? null,
    parentTeamId: input.parentTeamId ?? null,
    leadId: input.leadId ?? null,
    minMembers: input.minMembers,
    maxMembers: input.maxMembers,
    color: input.color,
    tags: input.tags,
    updatedAt: nowIso(),
  }))!;
  emitToProject(projectId, "teams", updated);
  return updated;
}

export async function deleteTeam(user: User, projectId: string, teamId: string): Promise<void> {
  await requireProjectAccess(projectId, user, "project.edit");
  const db = getStore();
  const teams = await db.collection<Team>("teams").find({ where: { projectId } });
  const team = teams.find((t) => t.id === teamId);
  if (!team) throw new AppError("Team not found.", { status: 404 });
  if (team.name === "General" && !team.parentTeamId) {
    throw new AppError("The General team cannot be deleted.", { status: 409 });
  }
  for (const child of teams.filter((t) => t.parentTeamId === teamId)) {
    await db.collection<Team>("teams").update(child.id, { parentTeamId: team.parentTeamId ?? null, updatedAt: nowIso() });
  }
  const links = await db.collection<TeamMember>("team_members").find({ where: { teamId } });
  for (const link of links) await db.collection<TeamMember>("team_members").remove(link.id);
  await db.collection<Team>("teams").remove(teamId);
  await logAudit({ actor: user, action: "team.delete", targetType: "team", targetId: teamId, meta: { projectId } });
  emitToProject(projectId, "teams", { id: teamId, deleted: true });
}

export async function assignTeamMember(
  user: User,
  projectId: string,
  input: { teamId: string; userId: string; isLead: boolean }
): Promise<void> {
  await requireProjectAccess(projectId, user, "project.edit");
  const db = getStore();
  const team = await db.collection<Team>("teams").get(input.teamId);
  if (!team || team.projectId !== projectId) throw new AppError("Team not found.", { status: 404 });
  const membership = (
    await db
      .collection<ProjectMember>("project_members")
      .find({ where: { projectId, userId: input.userId, status: "active" }, limit: 1 })
  )[0];
  if (!membership) throw new AppError("That person is not an active project member.", { status: 422 });

  const links = await db.collection<TeamMember>("team_members").find({ where: { projectId } });
  const teamLinks = links.filter((l) => l.teamId === team.id && l.userId !== input.userId);
  const alreadyThere = capsLinksIncludes(links, team.id, input.userId);
  if (!alreadyThere && teamLinks.length >= team.maxMembers) {
    throw new AppError(`“${team.name}” is full (${team.maxMembers} members).`, { status: 409 });
  }
  for (const other of links.filter((l) => l.userId === input.userId && l.teamId !== team.id)) {
    await db.collection<TeamMember>("team_members").remove(other.id);
  }
  const existing = links.find((l) => l.teamId === team.id && l.userId === input.userId);
  const now = nowIso();
  if (existing) {
    await db.collection<TeamMember>("team_members").update(existing.id, { isLead: input.isLead, updatedAt: now });
  } else {
    await db.collection<TeamMember>("team_members").insert({
      id: crypto.randomUUID(),
      projectId,
      teamId: team.id,
      userId: input.userId,
      isLead: input.isLead,
      createdAt: now,
      updatedAt: now,
    });
  }
  if (input.isLead) {
    await db.collection<Team>("teams").update(team.id, { leadId: input.userId, updatedAt: now });
    await db.collection<ProjectMember>("project_members").update(membership.id, {
      teamId: team.id,
      updatedAt: now,
    });
  }
  emitToProject(projectId, "teams", { id: team.id });
}

function capsLinksIncludes(links: TeamMember[], teamId: string, userId: string): boolean {
  return links.some((l) => l.teamId === teamId && l.userId === userId);
}

export async function removeTeamMember(
  user: User,
  projectId: string,
  teamId: string,
  userId: string,
  input: { reasons: string[]; note: string }
): Promise<void> {
  const { project } = await requireProjectAccess(projectId, user, "project.edit");
  const team = await getStore().collection<Team>("teams").get(teamId);
  if (!team || team.projectId !== projectId) throw new AppError("Team not found.", { status: 404 });
  const labels = removalReasonLabels(input.reasons);
  const note = input.note.trim();
  if (labels.length === 0) throw new AppError("Select at least one reason for removing the member.", { status: 422 });
  if (!note) throw new AppError("Add a short explanation for the member.", { status: 422 });
  const db = getStore();
  const links = await db.collection<TeamMember>("team_members").find({ where: { projectId, teamId } });
  for (const link of links.filter((l) => l.userId === userId)) {
    await db.collection<TeamMember>("team_members").remove(link.id);
  }
  if (team.leadId === userId) {
    await db.collection<Team>("teams").update(teamId, { leadId: null, updatedAt: nowIso() });
  }
  await recordMembershipEvent(user, {
    scope: "team",
    action: "remove",
    subjectUserId: userId,
    scopeName: `${team.name} · ${project.title}`,
    reasons: labels,
    note,
    projectId,
    teamId,
  });
  emitToProject(projectId, "teams", { id: teamId });
}

export async function delegateAssistant(
  user: User,
  projectId: string,
  input: { memberId: string; capabilities: string[]; expiresAt: string }
): Promise<void> {
  const { membership: actorMembership } = await requireProjectAccess(projectId, user, "members.manage");
  const ctx = await getEntitlements(user);
  requireFeature(ctx, "assistants");
  const db = getStore();
  const target = await db.collection<ProjectMember>("project_members").get(input.memberId);
  if (!target || target.projectId !== projectId) throw new AppError("Member not found.", { status: 404 });
  if (target.role === "owner") throw new AppError("The owner cannot be an assistant.", { status: 409 });
  const expiry = new Date(input.expiresAt);
  if (expiry.getTime() <= Date.now()) throw new AppError("Expiry must be in the future.", { status: 422 });
  if (expiry.getTime() > Date.now() + 90 * 86_400_000) {
    throw new AppError("Assistants can be delegated for at most 90 days.", { status: 422 });
  }
  const actorCaps = capabilitiesForMember(actorMembership);
  const requested = input.capabilities as Capability[];
  const overreach = requested.filter((cap) => !actorCaps.has(cap));
  if (overreach.length) {
    throw new AppError("You can only delegate capabilities you hold yourself.", { status: 403 });
  }
  await db.collection<ProjectMember>("project_members").update(target.id, {
    assistantForId: user.id,
    assistantCapabilities: requested,
    assistantExpiresAt: expiry.toISOString(),
    updatedAt: nowIso(),
  });
  await notify({
    userId: target.userId,
    type: "team",
    title: "You are now an assistant",
    body: `${user.name} delegated ${requested.length} capabilit${requested.length === 1 ? "y" : "ies"} to you until ${expiry.toLocaleDateString("en-US")}.`,
    projectId,
    actorId: user.id,
    href: `/app/projects/${projectId}?tab=teams`,
    dedupeKey: `assistant:${target.id}:${expiry.toISOString()}`,
  });
  await logAudit({
    actor: user,
    action: "assistant.delegate",
    targetType: "member",
    targetId: target.id,
    meta: { projectId, capabilities: requested, expiresAt: expiry.toISOString() },
  });
  emitToProject(projectId, "teams", { id: target.id });
}

export async function revokeAssistant(user: User, projectId: string, memberId: string): Promise<void> {
  await requireProjectAccess(projectId, user, "members.manage");
  const db = getStore();
  const target = await db.collection<ProjectMember>("project_members").get(memberId);
  if (!target || target.projectId !== projectId) throw new AppError("Member not found.", { status: 404 });
  await db.collection<ProjectMember>("project_members").update(memberId, {
    assistantForId: null,
    assistantCapabilities: [],
    assistantExpiresAt: null,
    updatedAt: nowIso(),
  });
  await logAudit({
    actor: user,
    action: "assistant.revoke",
    targetType: "member",
    targetId: memberId,
    meta: { projectId },
  });
  emitToProject(projectId, "teams", { id: memberId });
}
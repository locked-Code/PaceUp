import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { capabilitiesForMember, type Capability } from "@/lib/permissions";
import { emitToProject, emitToUser } from "@/lib/realtime";
import { notify } from "@/lib/notify";
import { nowIso } from "@/lib/utils";
import { toIsoStamp, validateDateRange } from "@/lib/scheduling";
import { sanitizeRichText } from "@/lib/sanitize";
import type {
  ActivityEvent,
  Batch,
  Invitation,
  Phase,
  Project,
  ProjectMember,
  ProjectRole,
  Task,
  User,
} from "@/lib/types";
import type { ProjectInput } from "@/lib/validators";
import { hasProjectPasscodeTicket, logAudit, requireProjectAccess } from "@/server/access";
import { assertProjectLimit, getEntitlements } from "@/server/entitlements";
import { incrementTrialProjectCount } from "@/server/services/trials";
import { ensurePersonalOrg } from "@/server/services/organizations";
import { ensureGeneralTeam } from "@/server/services/teams";
import { sweepExpired } from "@/server/services/expiry";

export interface ProjectBundle {
  project: Project;
  hasPasscode: boolean;
  membership: ProjectMember;
  phases: Phase[];
  batches: Batch[];
  tasks: Task[];
  members: (ProjectMember & { user: Pick<User, "id" | "name" | "email" | "avatarUrl"> | null })[];
  invitations: Invitation[];
  activity: ActivityEvent[];
  capabilities: Capability[];
}

export async function logActivity(input: {
  projectId: string;
  actor: Pick<User, "id" | "name">;
  type: string;
  summary: string;
  targetType?: string;
  targetId?: string;
  meta?: Record<string, unknown>;
}): Promise<void> {
  const now = nowIso();
  const event: ActivityEvent = {
    id: crypto.randomUUID(),
    projectId: input.projectId,
    actorId: input.actor.id,
    actorName: input.actor.name,
    type: input.type,
    targetType: input.targetType ?? null,
    targetId: input.targetId ?? null,
    summary: input.summary,
    meta: input.meta ?? {},
    createdAt: now,
    updatedAt: now,
  };
  await getStore().collection<ActivityEvent>("activity").insert(event);
  emitToProject(input.projectId, "activity", event);
}

export async function listUserProjects(userId: string): Promise<Project[]> {
  const memberships = await getStore()
    .collection<ProjectMember>("project_members")
    .find({ where: { userId, status: "active" } });
  if (!memberships.length) return [];
  const ids = new Set(memberships.map((m) => m.projectId));
  const all = await getStore().collection<Project>("projects").find();
  return all
    .filter((p) => ids.has(p.id))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getProjectBundle(projectId: string, user: User): Promise<ProjectBundle> {
  const db = getStore();
  const project = await db.collection<Project>("projects").get(projectId);
  if (!project) throw new AppError("Project not found.", { status: 404 });
  const membership = (
    await db.collection<ProjectMember>("project_members").find({ where: { projectId, userId: user.id }, limit: 1 })
  )[0];
  if (!membership || membership.status === "removed") {
    throw new AppError("You do not have access to this project.", { status: 403 });
  }
  if (!project.joinToken || project.joinEnabled === undefined || project.methodology === undefined) {
    const patched = await db.collection<Project>("projects").update(project.id, {
      joinToken: project.joinToken ?? newJoinToken(),
      joinEnabled: project.joinEnabled ?? true,
      joinRole: project.joinRole ?? "viewer",
      methodology: project.methodology ?? "hybrid",
    });
    if (patched) Object.assign(project, patched);
  }
  if (membership.status === "suspended") {
    throw new AppError("Your membership is suspended. You can submit an appeal from the project page.", {
      status: 403,
      code: "membership_suspended",
    });
  }
  if (project.passcodeHash && !(await hasProjectPasscodeTicket(project.id, user.id))) {
    throw new AppError("This project is locked.", { status: 403, code: "project_locked" });
  }

  const [phases, batches, tasks, membersRaw, invitations, activity] = await Promise.all([
    db.collection<Phase>("phases").find({ where: { projectId }, orderBy: { field: "order", direction: "asc" } }),
    db.collection<Batch>("batches").find({ where: { projectId }, orderBy: { field: "order", direction: "asc" } }),
    db.collection<Task>("tasks").find({ where: { projectId }, orderBy: { field: "createdAt", direction: "desc" } }),
    db.collection<ProjectMember>("project_members").find({ where: { projectId } }),
    db
      .collection<Invitation>("invitations")
      .find({ where: { projectId }, orderBy: { field: "createdAt", direction: "desc" }, limit: 50 }),
    db
      .collection<ActivityEvent>("activity")
      .find({ where: { projectId }, orderBy: { field: "createdAt", direction: "desc" }, limit: 40 }),
  ]);
  await sweepExpired(project, phases, batches, tasks);

  const users = await db.collection<User>("users").find();
  const userById = new Map(users.map((u) => [u.id, u]));
  const members = membersRaw.map((m) => {
    const found = userById.get(m.userId);
    return {
      ...m,
      user: found
        ? {
            id: found.id,
            name: found.name,
            email: found.email,
            avatarUrl: found.avatarUrl ?? null,
          }
        : null,
    };
  });

  const safeProject = { ...project };
  delete safeProject.passcodeHash;
  return {
    project: safeProject,
    hasPasscode: Boolean(project.passcodeHash),
    membership,
    phases,
    batches,
    tasks,
    members,
    invitations,
    activity,
    capabilities: [...capabilitiesForMember(membership)],
  };
}

async function assertProjectOwnerLimit(user: User): Promise<void> {
  const ctx = await getEntitlements(user);
  const owned = await getStore().collection<Project>("projects").find({ where: { ownerId: user.id } });
  const trialActive = Boolean(ctx.trial && !ctx.premium && new Date(ctx.trial.endsAt).getTime() > Date.now());
  const created = trialActive ? Math.max(owned.length, ctx.trial!.projectCreations ?? 0) : owned.length;
  assertProjectLimit(ctx, created);
}

function newJoinToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function createProject(user: User, input: ProjectInput): Promise<Project> {
  await assertProjectOwnerLimit(user);
  const org = await ensurePersonalOrg(user);
  const now = nowIso();
  const project: Project = {
    id: crypto.randomUUID(),
    ownerId: user.id,
    orgId: org.id,
    title: input.title,
    description: input.description,
    overviewHtml: input.overviewHtml ? sanitizeRichText(input.overviewHtml) : undefined,
    objectives: input.objectives,
    scope: input.scope,
    deliverables: input.deliverables,
    successCriteria: input.successCriteria,
    startDate: toIsoStamp(input.startDate, input.startTime),
    endDate: toIsoStamp(input.endDate, input.endTime),
    category: input.category,
    priority: input.priority,
    visibility: input.visibility,
    tags: input.tags,
    stakeholders: input.stakeholders,
    risks: input.risks,
    budgetCents: input.budgetCents ?? null,
    currency: input.currency.toUpperCase(),
    coverUrl: input.coverUrl ?? null,
    logoDataUrl: input.logoDataUrl ?? null,
    timezone: input.timezone,
    accentColor: input.accentColor,
    methodology: input.methodology,
    joinToken: newJoinToken(),
    joinEnabled: true,
    joinRole: "viewer",
    status: "draft",
    hierarchyLabels: input.hierarchyLabels,
    allowParallelPhases: input.allowParallelPhases,
    allowParallelBatches: input.allowParallelBatches,
    activatedAt: null,
    completedAt: null,
    memberCount: 1,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const member: ProjectMember = {
    id: crypto.randomUUID(),
    projectId: project.id,
    userId: user.id,
    role: "owner",
    status: "active",
    invitedBy: null,
    joinedAt: now,
    reason: null,
    appealStatus: "none",
    createdAt: now,
    updatedAt: now,
  };

  const db = getStore();
  await db.collection<Project>("projects").insert(project);
  await db.collection<ProjectMember>("project_members").insert(member);
  const ownerCtx = await getEntitlements(user);
  if (ownerCtx.trial && !ownerCtx.premium) await incrementTrialProjectCount(user.id);
  await ensureGeneralTeam(project);
  await logActivity({
    projectId: project.id,
    actor: user,
    type: "project.created",
    summary: `${user.name} created the project “${project.title}”.`,
    targetType: "project",
    targetId: project.id,
  });
  await logAudit({
    actor: user,
    action: "project.create",
    targetType: "project",
    targetId: project.id,
    meta: { title: project.title },
  });
  emitToUser(user.id, "projects", project);
  return project;
}

export async function updateProject(user: User, projectId: string, input: ProjectInput): Promise<Project> {
  const db = getStore();
  const project = await db.collection<Project>("projects").get(projectId);
  if (!project) throw new AppError("Project not found.", { status: 404 });
  const membership = (
    await db.collection<ProjectMember>("project_members").find({ where: { projectId, userId: user.id }, limit: 1 })
  )[0];
  if (!membership || membership.status !== "active") throw new AppError("No access to this project.", { status: 403 });
  if (project.ownerId !== user.id) {
    throw new AppError("Only the project owner can change project settings.", { status: 403, code: "owner_only" });
  }
  if (project.status === "archived") throw new AppError("Restore the project before editing it.", { status: 409 });

  const updatedStart = toIsoStamp(input.startDate, input.startTime);
  const updatedEnd = toIsoStamp(input.endDate, input.endTime);
  if (project.status === "active") {
    const tasks = await db.collection<Task>("tasks").find({ where: { projectId } });
    const outside = tasks.find((t) => t.dueDate > updatedEnd || t.startDate < updatedStart);
    if (outside) {
      throw new AppError(
        "You cannot shrink the project window while tasks fall outside the new dates. Adjust those tasks first.",
        { status: 409, code: "range_conflict" }
      );
    }
  }

  const now = nowIso();
  const updated = (await db.collection<Project>("projects").update(projectId, {
    title: input.title,
    description: input.description,
    overviewHtml: input.overviewHtml ? sanitizeRichText(input.overviewHtml) : null,
    objectives: input.objectives,
    scope: input.scope ?? null,
    deliverables: input.deliverables,
    successCriteria: input.successCriteria,
    startDate: updatedStart,
    endDate: updatedEnd,
    category: input.category,
    priority: input.priority,
    visibility: input.visibility,
    tags: input.tags,
    stakeholders: input.stakeholders,
    risks: input.risks,
    budgetCents: input.budgetCents ?? null,
    currency: input.currency.toUpperCase(),
    coverUrl: input.coverUrl ?? null,
    logoDataUrl: input.logoDataUrl ?? null,
    timezone: input.timezone,
    accentColor: input.accentColor,
    methodology: input.methodology,
    hierarchyLabels: input.hierarchyLabels,
    allowParallelPhases: input.allowParallelPhases,
    allowParallelBatches: input.allowParallelBatches,
    updatedAt: now,
  }))!;

  await logActivity({
    projectId,
    actor: user,
    type: "project.updated",
    summary: `${user.name} updated project details.`,
    targetType: "project",
    targetId: projectId,
  });
  await logAudit({ actor: user, action: "project.update", targetType: "project", targetId: projectId });
  emitToProject(projectId, "project", updated);
  return updated;
}

const METHODOLOGY_WORKFLOW: Record<
  NonNullable<Project["methodology"]>,
  { level1: string; level2: string; parallelPhases: boolean; parallelBatches: boolean } | null
> = {
  waterfall: { level1: "Phase", level2: "Batch", parallelPhases: false, parallelBatches: false },
  spiral: { level1: "Cycle", level2: "Spiral", parallelPhases: false, parallelBatches: false },
  agile: { level1: "Sprint", level2: "Story", parallelPhases: true, parallelBatches: false },
  kanban: { level1: "Stage", level2: "Swimlane", parallelPhases: true, parallelBatches: true },
  hybrid: null,
};

export async function switchMethodology(
  user: User,
  projectId: string,
  input: { methodology: NonNullable<Project["methodology"]>; applyWorkflow: boolean }
): Promise<Project> {
  const { project, membership } = await requireProjectAccess(projectId, user, "project.edit");
  if (project.ownerId !== user.id) {
    throw new AppError("Only the project owner can change the methodology.", { status: 403, code: "owner_only" });
  }
  if (project.status === "archived") throw new AppError("Restore the project before changing methodology.", { status: 409 });
  const preset = METHODOLOGY_WORKFLOW[input.methodology];
  const patch: Record<string, unknown> = { methodology: input.methodology, updatedAt: nowIso() };
  if (input.applyWorkflow && preset) {
    patch.hierarchyLabels = { level1: preset.level1, level2: preset.level2 };
    patch.allowParallelPhases = preset.parallelPhases;
    patch.allowParallelBatches = preset.parallelBatches;
  }
  const updated = (await getStore().collection<Project>("projects").update(projectId, patch))!;
  await logActivity({
    projectId,
    actor: user,
    type: "project.methodology",
    summary: `${user.name} switched the workflow to ${input.methodology}${input.applyWorkflow ? " and applied its planning defaults" : ""}.`,
    targetType: "project",
    targetId: projectId,
  });
  await logAudit({
    actor: user,
    action: "project.methodology_switch",
    targetType: "project",
    targetId: projectId,
    meta: { methodology: input.methodology, applyWorkflow: input.applyWorkflow, role: membership.role },
  });
  emitToProject(projectId, "project", updated);
  return updated;
}

export async function activateProject(user: User, projectId: string): Promise<Project> {
  const db = getStore();
  const project = await db.collection<Project>("projects").get(projectId);
  if (!project) throw new AppError("Project not found.", { status: 404 });
  const membership = (
    await db.collection<ProjectMember>("project_members").find({ where: { projectId, userId: user.id }, limit: 1 })
  )[0];
  if (!membership || !capabilitiesForMember(membership).has("project.activate")) {
    throw new AppError("Only the owner or a manager can activate this project.", { status: 403 });
  }
  if (project.status !== "draft" && project.status !== "planned") {
    throw new AppError("Only draft or planned projects can be activated.", { status: 409 });
  }
  const problem = validateDateRange({ startDate: project.startDate, endDate: project.endDate }, "Project dates");
  if (problem) throw new AppError(problem, { status: 422 });

  const now = nowIso();
  const updated = (await db.collection<Project>("projects").update(projectId, {
    status: "active",
    activatedAt: now,
    updatedAt: now,
  }))!;
  await logActivity({
    projectId,
    actor: user,
    type: "project.activated",
    summary: `${user.name} activated the project. Dates are confirmed: ${project.startDate} → ${project.endDate}.`,
    targetType: "project",
    targetId: projectId,
  });
  await logAudit({ actor: user, action: "project.activate", targetType: "project", targetId: projectId });
  const members = await db.collection<ProjectMember>("project_members").find({ where: { projectId, status: "active" } });
  for (const member of members) {
    if (member.userId === user.id) continue;
    await notify({
      userId: member.userId,
      type: "member_changed",
      title: "Project activated",
      body: `${project.title} is now active (${project.startDate} → ${project.endDate}).`,
      projectId,
      actorId: user.id,
      href: `/app/projects/${projectId}`,
      dedupeKey: `project-active:${projectId}`,
    });
  }
  emitToProject(projectId, "project", updated);
  return updated;
}

export async function setProjectStatus(
  user: User,
  projectId: string,
  status: "completed" | "cancelled" | "archived" | "planned" | "on_hold"
): Promise<Project> {
  const db = getStore();
  const project = await db.collection<Project>("projects").get(projectId);
  if (!project) throw new AppError("Project not found.", { status: 404 });
  const membership = (
    await db.collection<ProjectMember>("project_members").find({ where: { projectId, userId: user.id }, limit: 1 })
  )[0];
  if (!membership || !capabilitiesForMember(membership).has("project.edit")) {
    throw new AppError("Your role cannot change the project status.", { status: 403 });
  }
  const now = nowIso();
  const patch: Record<string, unknown> = { status, updatedAt: now };
  if (status === "completed") patch.completedAt = now;
  if (status === "archived") patch.archivedAt = now;
  if (status !== "archived") patch.archivedAt = null;
  const updated = (await db.collection<Project>("projects").update(projectId, patch))!;
  await logActivity({
    projectId,
    actor: user,
    type: "project.status",
    summary: `${user.name} changed the status to ${status.replace("_", " ")}.`,
    targetType: "project",
    targetId: projectId,
  });
  await logAudit({ actor: user, action: `project.${status}`, targetType: "project", targetId: projectId });
  emitToProject(projectId, "project", updated);
  return updated;
}

export async function deleteProject(user: User, projectId: string, confirmTitle: string): Promise<void> {
  const db = getStore();
  const project = await db.collection<Project>("projects").get(projectId);
  if (!project) throw new AppError("Project not found.", { status: 404 });
  if (project.ownerId !== user.id) throw new AppError("Only the project owner can delete it.", { status: 403 });
  if (confirmTitle.trim() !== project.title) {
    throw new AppError("Type the project title exactly to confirm deletion.", { status: 422 });
  }

  await logAudit({
    actor: user,
    action: "project.delete",
    targetType: "project",
    targetId: projectId,
    meta: { title: project.title },
  });

  const collections = ["tasks", "batches", "phases", "project_members", "invitations", "messages", "resources"] as const;
  for (const name of collections) {
    const rows = await db.collection(name).find({ where: { projectId } });
    for (const row of rows) await db.collection(name).remove((row as { id: string }).id);
  }
  const comments = await db.collection("comments").find({ where: { projectId } });
  for (const comment of comments) await db.collection("comments").remove((comment as { id: string }).id);
  const events = await db.collection<ActivityEvent>("activity").find({ where: { projectId } });
  for (const event of events) await db.collection("activity").remove(event.id);
  await db.collection<Project>("projects").remove(projectId);
}

export interface ProjectSummary {
  project: Project;
  role: ProjectRole;
  totalTasks: number;
  approvedTasks: number;
  overdueTasks: number;
  progress: number;
}

export async function getProjectSummaries(userId: string): Promise<ProjectSummary[]> {
  const projects = await listUserProjects(userId);
  if (!projects.length) return [];
  const memberships = await getStore()
    .collection<ProjectMember>("project_members")
    .find({ where: { userId, status: "active" } });
  const roleByProject = new Map(memberships.map((m) => [m.projectId, m.role]));
  const tasks = await getStore().collection<Task>("tasks").find();
  const today = new Date().toISOString().slice(0, 10);
  return projects.map((project) => {
    const list = tasks.filter((t) => t.projectId === project.id);
    const approved = list.filter((t) => t.status === "approved").length;
    const overdue = list.filter(
      (t) => t.status !== "approved" && t.status !== "cancelled" && t.dueDate.slice(0, 10) < today
    ).length;
    return {
      project,
      role: roleByProject.get(project.id) ?? "viewer",
      totalTasks: list.length,
      approvedTasks: approved,
      overdueTasks: overdue,
      progress: list.length ? Math.round((approved / list.length) * 100) : 0,
    };
  });
}

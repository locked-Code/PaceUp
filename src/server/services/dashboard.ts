import { getStore } from "@/lib/db";
import type { ActivityEvent, Batch, Phase, Project, ProjectMember, Task, User } from "@/lib/types";
import { dateOnly } from "@/lib/scheduling";
import { getProjectSummaries, type ProjectSummary } from "./projects";
import { getStorageSummary, type StorageSummary } from "./storage";
import { unreadNotificationCount } from "./notifications";

export interface DashboardTask extends Task {
  projectTitle: string;
  phaseTitle: string;
}

export interface DashboardData {
  summaries: ProjectSummary[];
  assigned: DashboardTask[];
  reviewQueue: DashboardTask[];
  upcoming: DashboardTask[];
  activity: ActivityEvent[];
  unreadNotifications: number;
  storage: StorageSummary;
  pendingInvitations: number;
  counts: {
    activeProjects: number;
    assignedOpen: number;
    reviewPending: number;
    dueSoon: number;
  };
}

export async function getDashboardData(user: User): Promise<DashboardData> {
  const db = getStore();
  const [summaries, memberships, tasks, projects, phases, storage, invitations] = await Promise.all([
    getProjectSummaries(user.id),
    db.collection<ProjectMember>("project_members").find({ where: { userId: user.id, status: "active" } }),
    db.collection<Task>("tasks").find(),
    db.collection<Project>("projects").find(),
    db.collection<Phase>("phases").find(),
    getStorageSummary(user),
    db.collection("invitations").find({ where: { invitedUserId: user.id, status: "pending" } }),
  ]);

  const projectById = new Map(projects.map((p) => [p.id, p]));
  const phaseById = new Map(phases.map((p) => [p.id, p]));
  const memberProjectIds = new Set(memberships.map((m) => m.projectId));
  const projectTasks = tasks.filter((t) => memberProjectIds.has(t.projectId));

  const enrich = (task: Task): DashboardTask => ({
    ...task,
    projectTitle: projectById.get(task.projectId)?.title ?? "Project",
    phaseTitle: phaseById.get(task.phaseId)?.title ?? "Phase",
  });

  const today = dateOnly(new Date().toISOString())!;
  const assignedAll = projectTasks.filter(
    (t) =>
      t.assigneeIds.includes(user.id) &&
      !["approved", "cancelled"].includes(t.status) &&
      t.status !== "submitted"
  );
  const assigned = assignedAll
    .map(enrich)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 8);

  const reviewRoles = new Set(["owner", "manager", "lead", "reviewer"]);
  const reviewProjectIds = new Set(memberships.filter((m) => reviewRoles.has(m.role)).map((m) => m.projectId));
  const reviewAll = projectTasks.filter(
    (t) =>
      reviewProjectIds.has(t.projectId) &&
      t.status === "submitted" &&
      t.submission?.submittedBy !== user.id
  );
  const reviewQueue = reviewAll
    .map(enrich)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 8);

  const horizon = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
  const dueSoonAll = assignedAll.filter(
    (t) => dateOnly(t.dueDate)! >= today && dateOnly(t.dueDate)! <= horizon
  );
  const upcoming = dueSoonAll
    .map(enrich)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 10);

  const activityRows = await db
    .collection<ActivityEvent>("activity")
    .find({ orderBy: { field: "createdAt", direction: "desc" }, limit: 80 });
  const activity = activityRows.filter((a) => a.projectId && memberProjectIds.has(a.projectId)).slice(0, 10);

  const unread = await unreadNotificationCount(user.id);
  const pendingInvitations = invitations.filter((i) => new Date(i.expiresAt).getTime() > Date.now()).length;

  return {
    summaries,
    assigned,
    reviewQueue,
    upcoming,
    activity,
    unreadNotifications: unread,
    storage,
    pendingInvitations,
    counts: {
      activeProjects: summaries.filter((s) => s.project.status === "active").length,
      assignedOpen: assignedAll.length,
      reviewPending: reviewAll.length,
      dueSoon: dueSoonAll.length,
    },
  };
}

export interface WorkTask extends Task {
  projectTitle: string;
  projectAccent: string;
  phaseTitle: string;
  batchTitle: string;
  role: ProjectMember["role"];
  reviewable: boolean;
  submittedByMe: boolean;
  assignedToMe: boolean;
}

export interface MyWorkData {
  rows: WorkTask[];
  projects: { id: string; title: string; accentColor: string }[];
  counts: { assigned: number; review: number; submitted: number };
}

export async function getMyWork(user: User): Promise<MyWorkData> {
  const db = getStore();
  const memberships = await db
    .collection<ProjectMember>("project_members")
    .find({ where: { userId: user.id, status: "active" } });
  const projectIds = new Set(memberships.map((m) => m.projectId));
  const [projects, phases, batches] = await Promise.all([
    db.collection<Project>("projects").find(),
    db.collection<Phase>("phases").find(),
    db.collection<Batch>("batches").find(),
  ]);
  const visibleProjects = projects.filter((p) => projectIds.has(p.id));
  const tasks = (
    await Promise.all(
      visibleProjects.map((p) => db.collection<Task>("tasks").find({ where: { projectId: p.id } }))
    )
  ).flat();

  const projectById = new Map(visibleProjects.map((p) => [p.id, p]));
  const phaseById = new Map(phases.map((p) => [p.id, p]));
  const batchById = new Map(batches.map((b) => [b.id, b]));
  const roleByProject = new Map(memberships.map((m) => [m.projectId, m.role]));
  const reviewerRoles = new Set(["owner", "manager", "lead", "reviewer"]);

  const rows: WorkTask[] = [];
  for (const task of tasks) {
    const project = projectById.get(task.projectId);
    const role = roleByProject.get(task.projectId);
    if (!project || !role) continue;
    const assignedToMe = task.assigneeIds.includes(user.id);
    const submittedByMe = task.submission?.submittedBy === user.id;
    const reviewable = task.status === "submitted" && reviewerRoles.has(role) && !submittedByMe;
    if (!assignedToMe && !submittedByMe && !reviewable) continue;
    rows.push({
      ...task,
      projectTitle: project.title,
      projectAccent: project.accentColor,
      phaseTitle: phaseById.get(task.phaseId)?.title ?? "Phase",
      batchTitle: task.batchId ? batchById.get(task.batchId)?.title ?? "Batch" : "No batch",
      role,
      reviewable,
      submittedByMe,
      assignedToMe,
    });
  }

  rows.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return {
    rows,
    projects: visibleProjects.map((p) => ({ id: p.id, title: p.title, accentColor: p.accentColor })),
    counts: {
      assigned: rows.filter((r) => r.assignedToMe && !["approved", "cancelled"].includes(r.status)).length,
      review: rows.filter((r) => r.reviewable).length,
      submitted: rows.filter((r) => r.submittedByMe).length,
    },
  };
}

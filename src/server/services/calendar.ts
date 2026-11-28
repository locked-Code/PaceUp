import { getStore } from "@/lib/db";
import { dateOnly, findAssigneeConflicts, projectWeekNumber, scheduleVarianceDays } from "@/lib/scheduling";
import { nowIso } from "@/lib/utils";
import type { Batch, Phase, Project, ProjectMember, Task, User } from "@/lib/types";
import { requireProjectAccess } from "@/server/access";

export interface CalendarConflict {
  first: Task;
  second: Task;
  assigneeNames: string[];
}

export interface CalendarData {
  project: Project;
  phases: Phase[];
  batches: Batch[];
  tasks: Task[];
  conflicts: CalendarConflict[];
  overdue: Task[];
  variance: { task: Task; days: number }[];
  weekNumbers: Record<string, number>;
}

export async function getCalendarData(projectId: string, user: User): Promise<CalendarData> {
  const { project } = await requireProjectAccess(projectId, user, "project.view");
  const db = getStore();
  const [phases, batches, tasks, members] = await Promise.all([
    db.collection<Phase>("phases").find({ where: { projectId } }),
    db.collection<Batch>("batches").find({ where: { projectId } }),
    db.collection<Task>("tasks").find({ where: { projectId } }),
    db.collection<ProjectMember>("project_members").find({ where: { projectId, status: "active" } }),
  ]);
  const users = await db.collection<User>("users").find();
  const userById = new Map(users.map((u) => [u.id, u]));

  const today = dateOnly(nowIso())!;
  const overdue = tasks.filter(
    (t) => !["approved", "cancelled"].includes(t.status) && dateOnly(t.dueDate)! < today
  );

  const conflicts: CalendarConflict[] = [];
  const seen = new Set<string>();
  for (const task of tasks.filter((t) => !["approved", "cancelled"].includes(t.status))) {
    const overlapping = findAssigneeConflicts(
      { id: task.id, startDate: task.startDate, endDate: task.dueDate, assigneeIds: task.assigneeIds },
      tasks
    );
    for (const other of overlapping) {
      const key = [task.id, other.id].sort().join(":");
      if (seen.has(key)) continue;
      seen.add(key);
      const shared = task.assigneeIds.filter((id) => other.assigneeIds.includes(id));
      conflicts.push({
        first: task,
        second: other,
        assigneeNames: shared.map((id) => userById.get(id)?.name ?? "Teammate"),
      });
    }
  }

  const variance = tasks
    .filter((t) => t.status === "approved" && t.completedAt)
    .map((t) => ({ task: t, days: scheduleVarianceDays(t.dueDate, t.completedAt!) }))
    .filter((entry) => entry.days !== 0);

  const weekNumbers: Record<string, number> = {};
  if (project.activatedAt || project.startDate) {
    for (const task of tasks) {
      weekNumbers[task.id] = projectWeekNumber(project.startDate, task.startDate);
    }
  }

  void members;
  return { project, phases, batches, tasks, conflicts, overdue, variance, weekNumbers };
}

export interface GlobalCalendarRow {
  id: string;
  projectId: string;
  projectTitle: string;
  projectAccent: string;
  title: string;
  startDate: string;
  endDate: string;
  status: Task["status"];
  priority: Task["priority"];
  assigneeIds: string[];
}

export interface GlobalCalendarData {
  rows: GlobalCalendarRow[];
  projects: { id: string; title: string; accentColor: string }[];
}

export async function getGlobalCalendar(user: User): Promise<GlobalCalendarData> {
  const db = getStore();
  const memberships = await db
    .collection<ProjectMember>("project_members")
    .find({ where: { userId: user.id, status: "active" } });
  const projectIds = new Set(memberships.map((m) => m.projectId));
  const allProjects = await db.collection<Project>("projects").find();
  const projects = allProjects.filter((p) => projectIds.has(p.id) && p.status !== "archived");
  const tasks = (
    await Promise.all(projects.map((p) => db.collection<Task>("tasks").find({ where: { projectId: p.id } })))
  ).flat();

  return {
    rows: tasks
      .filter((t) => t.status !== "cancelled")
      .map((t) => {
        const project = projects.find((p) => p.id === t.projectId)!;
        return {
          id: t.id,
          projectId: t.projectId,
          projectTitle: project.title,
          projectAccent: project.accentColor,
          title: t.title,
          startDate: t.startDate,
          endDate: t.dueDate,
          status: t.status,
          priority: t.priority,
          assigneeIds: t.assigneeIds,
        };
      })
      .sort((a, b) => a.endDate.localeCompare(b.endDate)),
    projects: projects.map((p) => ({ id: p.id, title: p.title, accentColor: p.accentColor })),
  };
}

export interface GanttRow {
  id: string;
  kind: "phase" | "batch" | "task";
  title: string;
  startDate: string;
  endDate: string;
  status: string;
  depth: number;
  parentId: string | null;
}

export function buildGanttRows(phases: Phase[], batches: Batch[], tasks: Task[]): GanttRow[] {
  const rows: GanttRow[] = [];
  const sortedPhases = [...phases].sort((a, b) => a.order - b.order || a.startDate.localeCompare(b.startDate));
  for (const phase of sortedPhases) {
    rows.push({
      id: phase.id,
      kind: "phase",
      title: phase.title,
      startDate: phase.startDate,
      endDate: phase.endDate,
      status: phase.status,
      depth: 0,
      parentId: null,
    });
    const phaseBatches = batches
      .filter((b) => b.phaseId === phase.id)
      .sort((a, b) => a.order - b.order || a.startDate.localeCompare(b.startDate));
    for (const batch of phaseBatches) {
      rows.push({
        id: batch.id,
        kind: "batch",
        title: batch.title,
        startDate: batch.startDate,
        endDate: batch.endDate,
        status: batch.status,
        depth: 1,
        parentId: phase.id,
      });
      const batchTasks = tasks.filter((t) => t.batchId === batch.id).sort((a, b) => a.startDate.localeCompare(b.startDate));
      for (const task of batchTasks) {
        rows.push({
          id: task.id,
          kind: "task",
          title: task.title,
          startDate: task.startDate,
          endDate: task.dueDate,
          status: task.status,
          depth: 2,
          parentId: batch.id,
        });
      }
    }
  }
  return rows;
}

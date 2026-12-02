import { getStore } from "@/lib/db";
import type { Project, Task, Team, TeamMember, User } from "@/lib/types";
import { requireProjectAccess } from "@/server/access";

export interface ProjectAnalytics {
  totals: {
    tasks: number;
    approved: number;
    open: number;
    overdue: number;
    completionPct: number;
    elapsedPct: number;
    onTrack: boolean;
    avgCycleDays: number | null;
  };
  statusMix: { status: string; count: number }[];
  weeklyCompletions: { week: string; approved: number; created: number }[];
  workload: { name: string; open: number; overdue: number; approved: number }[];
  teamLoad: { name: string; color: string; members: number; open: number; overdue: number; approved: number }[];
}

const WEEK = 7 * 86_400_000;

function weekLabel(date: Date): string {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export async function getProjectAnalytics(projectId: string, user: User): Promise<ProjectAnalytics & { project: Project }> {
  const { project } = await requireProjectAccess(projectId, user, "project.report");
  const db = getStore();
  const [tasks, teams, links, users] = await Promise.all([
    db.collection<Task>("tasks").find({ where: { projectId } }),
    db.collection<Team>("teams").find({ where: { projectId } }),
    db.collection<TeamMember>("team_members").find({ where: { projectId } }),
    db.collection<User>("users").find(),
  ]);
  const now = Date.now();
  const open = tasks.filter((t) => !["approved", "cancelled"].includes(t.status));
  const approved = tasks.filter((t) => t.status === "approved");
  const overdue = open.filter((t) => new Date(t.dueDate).getTime() < now);
  const start = new Date(project.startDate).getTime();
  const end = new Date(project.endDate).getTime();
  const elapsedPct = Math.min(100, Math.max(0, Math.round(((now - start) / Math.max(1, end - start)) * 100)));
  const completionPct = tasks.length ? Math.round((approved.length / tasks.length) * 100) : 0;

  const statuses = ["backlog", "ready", "in_progress", "blocked", "submitted", "changes_requested", "approved", "cancelled"];
  const statusMix = statuses.map((status) => ({ status, count: tasks.filter((t) => t.status === status).length }));

  const weeklyCompletions = Array.from({ length: 8 }).map((_, index) => {
    const offset = 7 - index;
    const from = now - offset * WEEK;
    const to = from + WEEK;
    return {
      week: weekLabel(new Date(from)),
      approved: approved.filter((t) => {
        const at = new Date(t.updatedAt).getTime();
        return at >= from && at < to;
      }).length,
      created: tasks.filter((t) => {
        const at = new Date(t.createdAt).getTime();
        return at >= from && at < to;
      }).length,
    };
  });

  const cycleDays = approved
    .map((t) => (new Date(t.updatedAt).getTime() - new Date(t.createdAt).getTime()) / 86_400_000)
    .filter((days) => days >= 0);
  const avgCycleDays = cycleDays.length
    ? Math.round((cycleDays.reduce((sum, days) => sum + days, 0) / cycleDays.length) * 10) / 10
    : null;

  const userById = new Map(users.map((u) => [u.id, u]));
  const workloadMap = new Map<string, { open: number; overdue: number; approved: number }>();
  for (const task of tasks) {
    for (const assignee of task.assigneeIds) {
      const row = workloadMap.get(assignee) ?? { open: 0, overdue: 0, approved: 0 };
      if (task.status === "approved") row.approved += 1;
      else if (task.status !== "cancelled") row.open += 1;
      if (task.status !== "approved" && task.status !== "cancelled" && new Date(task.dueDate).getTime() < now) row.overdue += 1;
      workloadMap.set(assignee, row);
    }
  }
  const workload = [...workloadMap.entries()]
    .map(([userId, row]) => ({ name: userById.get(userId)?.name.split(/\s+/)[0] ?? "Member", ...row }))
    .sort((a, b) => b.open - a.open)
    .slice(0, 10);

  const teamLoad = teams.map((team) => {
    const memberIds = links.filter((link) => link.teamId === team.id).map((link) => link.userId);
    const teamTasks = tasks.filter((task) => task.assigneeIds.some((id) => memberIds.includes(id)));
    return {
      name: team.name,
      color: team.color,
      members: memberIds.length,
      open: teamTasks.filter((t) => !["approved", "cancelled"].includes(t.status)).length,
      overdue: teamTasks.filter(
        (t) => !["approved", "cancelled"].includes(t.status) && new Date(t.dueDate).getTime() < now
      ).length,
      approved: teamTasks.filter((t) => t.status === "approved").length,
    };
  });

  return {
    project,
    totals: {
      tasks: tasks.length,
      approved: approved.length,
      open: open.length,
      overdue: overdue.length,
      completionPct,
      elapsedPct,
      onTrack: completionPct >= elapsedPct - 10,
      avgCycleDays,
    },
    statusMix,
    weeklyCompletions,
    workload,
    teamLoad,
  };
}
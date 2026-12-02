import { getStore } from "@/lib/db";
import type { Project, ProjectMember, Resource, Task, User } from "@/lib/types";

export interface QuickHit {
  id: string;
  label: string;
  hint?: string;
  href: string;
}

export interface QuickSearchResult {
  pages: QuickHit[];
  projects: QuickHit[];
  tasks: QuickHit[];
  people: QuickHit[];
  files: QuickHit[];
}

const PAGES: QuickHit[] = [
  { id: "console", label: "Console", hint: "Dashboard overview", href: "/app" },
  { id: "tasks", label: "My tasks", hint: "Everything assigned to you", href: "/app/tasks" },
  { id: "projects", label: "Projects", href: "/app/projects" },
  { id: "calendar", label: "Calendar", href: "/app/calendar" },
  { id: "messages", label: "Messages", href: "/app/messages" },
  { id: "storage", label: "Files & storage", href: "/app/storage" },
  { id: "ai", label: "AI assistant", href: "/app/ai" },
  { id: "assistant", label: "Assistant panel", href: "/app/assistant" },
  { id: "portfolio", label: "Portfolio", href: "/app/portfolio" },
  { id: "billing", label: "Plan & billing", href: "/app/billing" },
  { id: "logs", label: "Activity log", href: "/app/logs" },
  { id: "invitations", label: "Invitations", href: "/app/invitations" },
  { id: "notifications", label: "Notifications", href: "/app/notifications" },
  { id: "organization", label: "Organization", href: "/app/organization" },
  { id: "feedback", label: "Feedback & surveys", href: "/app/feedback" },
  { id: "questionnaires", label: "Questionnaires", href: "/app/questionnaires" },
  { id: "settings", label: "Settings", href: "/app/settings" },
  { id: "profile", label: "My profile", href: "/app/profile" },
  { id: "docs", label: "Documentation", href: "/docs" },
];

const ADMIN_PAGES: QuickHit[] = [
  { id: "admin", label: "Admin overview", href: "/app/admin" },
  { id: "admin-users", label: "Admin · Users", href: "/app/admin/users" },
  { id: "admin-audit", label: "Admin · Audit log", href: "/app/admin/audit" },
  { id: "admin-money", label: "Admin · Money flow", href: "/app/admin/money" },
  { id: "admin-support", label: "Admin · Support inbox", href: "/app/admin/support" },
  { id: "admin-cms", label: "Admin · Site content", href: "/app/admin/cms" },
  { id: "admin-feedback", label: "Admin · Feedback board", href: "/app/admin/feedback" },
  { id: "admin-questionnaires", label: "Admin · Questionnaires", href: "/app/admin/questionnaires" },
  { id: "admin-pricing", label: "Admin · Pricing", href: "/app/admin/pricing" },
  { id: "admin-settings", label: "Admin · Business controls", href: "/app/admin/settings" },
];

function matches(haystack: (string | null | undefined)[], needle: string): boolean {
  return haystack.some((value) => (value ?? "").toLowerCase().includes(needle));
}

/**
 * Workspace-scoped quick search for the console palette. Results are limited to
 * projects the member actively belongs to and to navigation pages they can
 * open. Public pages never call this service.
 */
export async function quickSearch(user: User, adminArea: boolean, rawQuery: string): Promise<QuickSearchResult> {
  const query = rawQuery.trim().slice(0, 120);
  const needle = query.toLowerCase();
  const db = getStore();

  const pagePool = adminArea ? [...PAGES, ...ADMIN_PAGES] : PAGES;
  const pages = (needle ? pagePool.filter((page) => matches([page.label, page.hint, page.href], needle)) : pagePool.slice(0, 6)).slice(
    0,
    6
  );

  if (!needle) {
    return { pages, projects: [], tasks: [], people: [], files: [] };
  }

  const memberships = await db
    .collection<ProjectMember>("project_members")
    .find({ where: { userId: user.id, status: "active" } });
  const projectIds = new Set(memberships.map((m) => m.projectId));

  const [allProjects, tasks, resources, users, allMemberships] = await Promise.all([
    db.collection<Project>("projects").find(),
    db.collection<Task>("tasks").find(),
    db.collection<Resource>("resources").find(),
    db.collection<User>("users").find(),
    db.collection<ProjectMember>("project_members").find({ where: { status: "active" } }),
  ]);

  const visibleProjects = allProjects.filter((project) => projectIds.has(project.id));
  const projectMatches = visibleProjects
    .filter((project) =>
      matches([project.title, project.description, project.category, project.scope, ...project.tags], needle)
    )
    .slice(0, 5)
    .map<QuickHit>((project) => ({
      id: project.id,
      label: project.title,
      hint: project.status === "active" ? "Active project" : project.status,
      href: `/app/projects/${project.id}`,
    }));

  const taskMatches = tasks
    .filter((task) => projectIds.has(task.projectId) && matches([task.title, task.description], needle))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 6)
    .map<QuickHit>((task) => ({
      id: task.id,
      label: task.title,
      hint: `Task · due ${task.dueDate}`,
      href: `/app/projects/${task.projectId}?tab=tasks&task=${task.id}`,
    }));

  const teammateIds = new Set<string>();
  for (const membership of allMemberships) {
    if (projectIds.has(membership.projectId)) teammateIds.add(membership.userId);
  }
  const peopleMatches = users
    .filter(
      (member) =>
        teammateIds.has(member.id) &&
        matches([member.name, member.email, member.profession, member.country], needle)
    )
    .slice(0, 4)
    .map<QuickHit>((member) => ({
      id: member.id,
      label: member.name,
      hint: member.profession ?? member.email,
      href: `/app/profile/${member.id}`,
    }));

  const fileMatches = resources
    .filter(
      (resource) =>
        Boolean(resource.projectId) &&
        projectIds.has(resource.projectId!) &&
        matches([resource.title, resource.description, resource.kind, resource.mimeType], needle)
    )
    .slice(0, 4)
    .map<QuickHit>((resource) => ({
      id: resource.id,
      label: resource.title,
      hint: `File · ${resource.kind}`,
      href: `/app/storage?project=${resource.projectId}`,
    }));

  return { pages, projects: projectMatches, tasks: taskMatches, people: peopleMatches, files: fileMatches };
}
